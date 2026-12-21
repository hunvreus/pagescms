import type { RuntimeConfiguration } from '#/server/runtime-config'

type GitHubAppConfiguration = NonNullable<RuntimeConfiguration['githubApp']>

const GITHUB_API_URL = 'https://api.github.com'
const appKeys = new Map<string, CryptoKey>()
const appTokens = new Map<
  string,
  { createdAt: number; expiresAt: number; token: string }
>()
const MAX_APP_CREDENTIALS = 8

function retain<T>(cache: Map<string, T>, key: string, value: T) {
  if (!cache.has(key) && cache.size >= MAX_APP_CREDENTIALS)
    cache.delete(cache.keys().next().value!)
  cache.set(key, value)
}

async function signingKey(privateKey: string) {
  const cached = appKeys.get(privateKey)
  if (cached) return cached
  const key = await crypto.subtle.importKey(
    'pkcs8',
    decodePem(privateKey),
    { name: 'RSASSA-PKCS1-v1_5', hash: 'SHA-256' },
    false,
    ['sign'],
  )
  retain(appKeys, privateKey, key)
  return key
}
const RSA_ALGORITHM_IDENTIFIER = Uint8Array.from([
  0x30, 0x0d, 0x06, 0x09, 0x2a, 0x86, 0x48, 0x86, 0xf7, 0x0d, 0x01, 0x01, 0x01,
  0x05, 0x00,
])

function encodeLength(length: number) {
  if (length < 0x80) return Uint8Array.of(length)
  const bytes: number[] = []
  for (let remaining = length; remaining > 0; remaining >>>= 8) {
    bytes.unshift(remaining & 0xff)
  }
  return Uint8Array.of(0x80 | bytes.length, ...bytes)
}

function der(tag: number, value: Uint8Array) {
  return Uint8Array.of(tag, ...encodeLength(value.byteLength), ...value)
}

function concatenate(...values: Uint8Array[]) {
  const result = new Uint8Array(
    values.reduce((length, value) => length + value.byteLength, 0),
  )
  let offset = 0
  for (const value of values) {
    result.set(value, offset)
    offset += value.byteLength
  }
  return result
}

function decodePem(privateKey: string) {
  const pkcs1 = privateKey.includes('BEGIN RSA PRIVATE KEY')
  const bytes = Uint8Array.from(
    atob(privateKey.replace(/-----[^-]+-----|\s/g, '')),
    (character) => character.charCodeAt(0),
  )
  if (!pkcs1) return bytes
  return der(
    0x30,
    concatenate(
      Uint8Array.of(0x02, 0x01, 0x00),
      RSA_ALGORITHM_IDENTIFIER,
      der(0x04, bytes),
    ),
  )
}

function base64Url(value: string | ArrayBuffer) {
  const bytes =
    typeof value === 'string'
      ? new TextEncoder().encode(value)
      : new Uint8Array(value)
  let binary = ''
  for (const byte of bytes) binary += String.fromCharCode(byte)
  return btoa(binary).replace(/=/g, '').replace(/\+/g, '-').replace(/\//g, '_')
}

export async function createGitHubAppJwt(
  configuration: Pick<GitHubAppConfiguration, 'appId' | 'privateKey'>,
  now = Date.now(),
) {
  const cacheKey = JSON.stringify([
    configuration.appId,
    configuration.privateKey,
  ])
  const cached = appTokens.get(cacheKey)
  if (cached && now >= cached.createdAt && now < cached.expiresAt)
    return cached.token

  const issuedAt = Math.floor(now / 1000) - 60
  const header = base64Url(JSON.stringify({ alg: 'RS256', typ: 'JWT' }))
  const payload = base64Url(
    JSON.stringify({
      iat: issuedAt,
      exp: issuedAt + 600,
      iss: configuration.appId,
    }),
  )
  const unsigned = `${header}.${payload}`
  const signature = await crypto.subtle.sign(
    'RSASSA-PKCS1-v1_5',
    await signingKey(configuration.privateKey),
    new TextEncoder().encode(unsigned),
  )
  const token = `${unsigned}.${base64Url(signature)}`
  retain(appTokens, cacheKey, {
    createdAt: now,
    expiresAt: (issuedAt + 600) * 1000 - 1_000,
    token,
  })
  return token
}

function requiredRecord(value: unknown) {
  if (typeof value !== 'object' || value === null || Array.isArray(value)) {
    throw new Error('GitHub returned an invalid App response')
  }
  return value as Record<string, unknown>
}

export class GitHubAppRequestError extends Error {
  constructor(
    readonly operation:
      'installationAccount' | 'repositoryInstallation' | 'installationToken',
    readonly status: number,
    readonly appId: string,
    readonly githubRequestId: string | null,
    readonly retryAfter?: string,
    private readonly quotaExceeded = false,
  ) {
    super(`GitHub App request failed with status ${status}`)
    this.name = 'GitHubAppRequestError'
  }

  get failure() {
    if (!this.rateLimited && (this.status === 401 || this.status === 403))
      return {
        status: 503,
        reason: 'github_app_denied',
        message:
          'GitHub rejected the Pages CMS app. Ask your Pages CMS administrator to check the app credentials and permissions.',
      } as const
    return {
      status: this.rateLimited ? 429 : 503,
      reason: 'github_unavailable',
      message: 'Could not check GitHub App access. Try again later.',
    } as const
  }

  get rateLimited() {
    return (
      this.status === 429 ||
      (this.status === 403 && (Boolean(this.retryAfter) || this.quotaExceeded))
    )
  }
}

export function createGitHubAppApi(
  configuration: Pick<GitHubAppConfiguration, 'appId' | 'privateKey'>,
  fetcher: typeof fetch = fetch,
) {
  async function request(
    operation: GitHubAppRequestError['operation'],
    path: string,
    init: RequestInit = {},
  ) {
    const response = await fetcher(`${GITHUB_API_URL}${path}`, {
      ...init,
      headers: {
        accept: 'application/vnd.github+json',
        authorization: `Bearer ${await createGitHubAppJwt(configuration)}`,
        'user-agent': 'pagescms',
        'x-github-api-version': '2022-11-28',
        ...init.headers,
      },
    })
    const body: unknown = await response.json().catch(() => ({}))
    if (!response.ok) {
      const retry = response.headers.get('retry-after')
      const retryAfter = retry && /^\d{1,8}$/.test(retry) ? retry : undefined
      const quotaExceeded =
        response.headers.get('x-ratelimit-remaining') === '0' ||
        (typeof body === 'object' &&
          body !== null &&
          'message' in body &&
          typeof body.message === 'string' &&
          /rate limit/i.test(body.message))
      const requestId = response.headers.get('x-github-request-id')
      throw new GitHubAppRequestError(
        operation,
        response.status,
        configuration.appId,
        requestId && /^[a-z0-9:_-]{1,128}$/i.test(requestId) ? requestId : null,
        retryAfter,
        quotaExceeded,
      )
    }
    return requiredRecord(body)
  }

  return {
    async getInstallationAccount(installationId: number): Promise<{
      id: number
      login: string
    }> {
      if (!Number.isInteger(installationId) || installationId <= 0)
        throw new Error('Invalid GitHub installation id')
      const body = await request(
        'installationAccount',
        `/app/installations/${installationId}`,
      )
      const account = requiredRecord(body.account)
      if (
        body.id !== installationId ||
        typeof account.id !== 'number' ||
        !Number.isSafeInteger(account.id) ||
        account.id <= 0 ||
        typeof account.login !== 'string' ||
        !account.login
      )
        throw new Error('GitHub returned an invalid installation account')
      return { id: account.id, login: account.login }
    },
    async getRepositoryInstallation(
      owner: string,
      repo: string,
    ): Promise<{
      id: number
      account: { login: string; type: 'User' | 'Organization' }
    }> {
      const body = await request(
        'repositoryInstallation',
        `/repos/${encodeURIComponent(owner)}/${encodeURIComponent(repo)}/installation`,
      )
      const account = requiredRecord(body.account)
      if (
        typeof body.id !== 'number' ||
        !Number.isInteger(body.id) ||
        body.id <= 0 ||
        typeof account.login !== 'string' ||
        (account.type !== 'User' && account.type !== 'Organization')
      ) {
        throw new Error('GitHub returned an invalid repository installation')
      }
      return {
        id: body.id,
        account: {
          login: account.login,
          type: account.type,
        },
      }
    },
    async createInstallationToken(installationId: number) {
      if (!Number.isInteger(installationId) || installationId <= 0) {
        throw new Error('Invalid GitHub installation id')
      }
      const body = await request(
        'installationToken',
        `/app/installations/${installationId}/access_tokens`,
        { method: 'POST' },
      )
      if (
        typeof body.token !== 'string' ||
        typeof body.expires_at !== 'string'
      ) {
        throw new Error('GitHub returned an invalid installation token')
      }
      const expiresAt = new Date(body.expires_at)
      if (Number.isNaN(expiresAt.getTime())) {
        throw new Error('GitHub returned an invalid token expiry')
      }
      return { token: body.token, expiresAt }
    },
  }
}
