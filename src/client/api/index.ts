import { MediaUploadConflict } from '#/shared/media-error'
import { CONTENT_CONFLICT } from '#/shared/content-conflict'
import {
  GITHUB_RECONNECT_REQUIRED,
  GITHUB_REFRESH_FAILED,
  GitHubCredentialError,
} from '#/shared/github-auth-error'

export class ApiUnavailableError extends Error {}
export class ApiNotFoundError extends Error {}
export class ApiAccountChangedError extends Error {}
export class ApiTransportError extends TypeError {}

export interface DeniedRepository {
  owner: string
  repo: string
  repoId?: string
}

export class RepositoryUnavailableError extends Error {
  constructor(
    readonly repository: DeniedRepository,
    readonly accountId: string,
    readonly confirmed: boolean,
  ) {
    super('This repository may not exist, or you may not have access to it.')
    this.name = 'AccessDeniedError'
  }
}

let onUnavailable:
  ((account: string, repository: DeniedRepository) => void) | undefined
let currentAccount: () => string | undefined = () => undefined
export function bindApiAccount(
  getAccount: () => string | undefined,
  unavailable?: typeof onUnavailable,
) {
  onUnavailable = unavailable
  currentAccount = getAccount
}

export async function readApi<T>(url: string, init?: RequestInit): Promise<T> {
  const account = currentAccount()
  let requestInit = init
  if (init?.method && init.method !== 'GET' && init.method !== 'HEAD') {
    const headers = new Headers(init.headers)
    if (account) headers.set('x-pagescms-account', account)
    requestInit = { ...init, headers }
  }
  // Only a rejection from fetch itself has no HTTP response to classify.
  const response = await fetch(url, {
    cache: 'no-store',
    ...requestInit,
  }).catch((error: unknown) => {
    if (error instanceof TypeError && !requestInit?.signal?.aborted)
      throw new ApiTransportError(error.message, { cause: error })
    throw error
  })
  if (!response.ok) {
    const body: unknown = await response.json().catch(() => null)
    const details =
      typeof body === 'object' && body !== null
        ? (body as Record<string, unknown>)
        : {}
    const error = apiFailure(response, details)
    if (
      error instanceof RepositoryUnavailableError &&
      error.confirmed &&
      account === error.accountId &&
      account === currentAccount()
    ) {
      onUnavailable?.(account, error.repository)
    }
    throw Object.assign(error, {
      status: response.status,
      requestId: response.headers.get('x-request-id') ?? undefined,
      retryAfter: response.headers.get('retry-after') ?? undefined,
      ...(typeof details.code === 'string' && { code: details.code }),
      ...(typeof details.reason === 'string' && { reason: details.reason }),
    })
  }
  return response.json<T>()
}

export function apiQuery<T>(path: string, input: unknown): Promise<T> {
  const params = new URLSearchParams()
  if (input && typeof input === 'object') {
    for (const [key, value] of Object.entries(input)) {
      if (value !== undefined && value !== null) params.set(key, String(value))
    }
  }
  const query = params.toString()
  return readApi(query ? `${path}?${query}` : path)
}

export function apiMutation<TInput, TOutput>(
  path: string,
  method: 'POST' | 'PATCH' | 'DELETE' = 'POST',
) {
  return (input: TInput): Promise<TOutput> => {
    return readApi(path, {
      method,
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify(input),
    })
  }
}

function apiFailure(response: Response, body: Record<string, unknown>): Error {
  const Failure =
    [500, 502, 503, 504].includes(response.status) &&
    !response.headers.has('retry-after')
      ? ApiUnavailableError
      : Error
  if (
    body.code === 'operation_error' &&
    'message' in body &&
    typeof body.message === 'string'
  )
    return new Failure(body.message)
  if (
    response.status === 502 &&
    body.code === 'github_request_failed' &&
    'status' in body
  )
    return new Error(
      `GitHub request failed (${body.status}). Please try again.`,
    )
  if (response.status === 413)
    return new Error('The request exceeds the size limit')
  if (response.status === 401) return new Error('Authentication required')
  if (response.status === 400) return new Error('Invalid request')
  if (response.status === 409) {
    if ('code' in body) {
      if (
        body.code === 'media_upload_conflict' &&
        'path' in body &&
        typeof body.path === 'string' &&
        'version' in body &&
        (body.version === null || typeof body.version === 'string')
      )
        return new MediaUploadConflict(
          body.path,
          body.version,
          'missing' in body && body.missing === true,
        )
      if (body.code === 'content_conflict') return new Error(CONTENT_CONFLICT)
      if (body.code === 'account_changed')
        return new ApiAccountChangedError(
          'Your signed-in account changed. Reload and try again.',
        )
    }
    return new Error('Internal server error')
  }
  if (response.status === 404) return new ApiNotFoundError('Not found')
  if (
    (response.status === 403 && body.code === GITHUB_RECONNECT_REQUIRED) ||
    (response.status === 503 && body.code === GITHUB_REFRESH_FAILED)
  )
    return new GitHubCredentialError(body.code)
  if (response.status === 403) {
    const denial = repositoryDenial(body)
    if (denial) return denial
    const error = Object.assign(new Error('Access denied'), {
      actionUrl: body.actionUrl,
    })
    error.name = 'AccessDeniedError'
    return error
  }
  return new Failure('Internal server error')
}

export function repositoryDenial(input: unknown) {
  if (!input || typeof input !== 'object') return
  const body = input as Record<string, unknown>
  if (
    body.code !== 'access_denied' ||
    (body.scope !== 'repository' && body.scope !== 'repository_unverified') ||
    body.reason !== 'permission_denied' ||
    typeof body.accountId !== 'string' ||
    !body.repository ||
    typeof body.repository !== 'object'
  )
    return
  const repo = body.repository as Record<string, unknown>
  if (
    typeof repo.owner === 'string' &&
    typeof repo.repo === 'string' &&
    (repo.repoId === undefined || typeof repo.repoId === 'string')
  )
    return new RepositoryUnavailableError(
      { owner: repo.owner, repo: repo.repo, repoId: repo.repoId },
      body.accountId,
      body.scope === 'repository',
    )
}
