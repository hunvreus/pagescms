import { afterEach, expect, it, vi } from 'vitest'
import { ApiTransportError, bindApiAccount, readApi } from '#/client/api/index'

afterEach(() => {
  bindApiAccount(() => undefined)
  vi.unstubAllGlobals()
})
it('preserves a safe operation error regardless of HTTP status', async () => {
  vi.stubGlobal(
    'fetch',
    vi.fn(async () =>
      Response.json(
        { code: 'operation_error', message: 'Invitations are unavailable' },
        { status: 503 },
      ),
    ),
  )
  await expect(readApi('/api/collaborators')).rejects.toThrow(
    'Invitations are unavailable',
  )
})

it('sends the active account with an API write', async () => {
  bindApiAccount(() => 'alice')
  const fetcher = vi.fn<typeof fetch>(async () => Response.json({ ok: true }))
  vi.stubGlobal('fetch', fetcher)
  await readApi('/api/entries/raw', { method: 'POST' })
  const headers = new Headers(fetcher.mock.calls[0][1]?.headers)
  expect(headers.get('x-pagescms-account')).toBe('alice')
})

it('marks a fetch rejection as a transport failure, but not a failed response body', async () => {
  const failure = new TypeError('Load failed')
  const fetcher = vi.fn<typeof fetch>().mockRejectedValueOnce(failure)
  vi.stubGlobal('fetch', fetcher)
  await expect(readApi('/api/entries')).rejects.toBeInstanceOf(
    ApiTransportError,
  )

  const response = Response.json({ sha: 'new-sha' })
  vi.spyOn(response, 'json').mockRejectedValueOnce(failure)
  fetcher.mockResolvedValueOnce(response)
  await expect(readApi('/api/entries')).rejects.toBe(failure)
})

it.each([undefined, true])(
  'preserves confirmed absence on an upload conflict (%s)',
  async (missing) => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async () =>
        Response.json(
          {
            code: 'media_upload_conflict',
            path: 'photo',
            version: null,
            missing,
          },
          { status: 409 },
        ),
      ),
    )
    await expect(readApi('/api/media')).rejects.toMatchObject({
      name: 'MediaUploadConflict',
      path: 'photo',
      version: null,
      missing: missing === true,
    })
  },
)

it('limits cleanup to a repository denial for the same active account', async () => {
  const cleanup = vi.fn()
  let account = 'alice'
  bindApiAccount(() => account, cleanup)
  const repository = { owner: 'owner', repo: 'site', repoId: '42' }
  const denial = {
    code: 'access_denied',
    reason: 'permission_denied',
    repository,
    accountId: 'alice',
  }
  const failed = (body: unknown) =>
    Response.json(body, {
      status: 403,
      headers: { 'x-request-id': 'request-123' },
    })
  const fetcher = vi
    .fn()
    .mockResolvedValueOnce(failed(denial))
    .mockResolvedValueOnce(
      failed({ ...denial, scope: 'repository_unverified' }),
    )
    .mockImplementation(async () => failed({ ...denial, scope: 'repository' }))
  vi.stubGlobal('fetch', fetcher)
  await expect(readApi('/api/repository')).rejects.toMatchObject({
    status: 403,
    requestId: 'request-123',
  })
  await expect(readApi('/api/repository')).rejects.toMatchObject({
    repository,
    confirmed: false,
  })
  expect(cleanup).not.toHaveBeenCalled()
  const pending = readApi('/api/repository')
  account = 'bob'
  await expect(pending).rejects.toThrow()
  expect(cleanup).not.toHaveBeenCalled()
  account = 'alice'
  await expect(readApi('/api/repository')).rejects.toMatchObject({
    repository,
    accountId: 'alice',
  })
  expect(cleanup).toHaveBeenCalledExactlyOnceWith('alice', repository)
})
it('retains the retry delay and operation reason', async () => {
  vi.stubGlobal(
    'fetch',
    vi.fn(async () =>
      Response.json(
        {
          code: 'operation_error',
          reason: 'github_unavailable',
          message: 'Try later',
        },
        { status: 429, headers: { 'retry-after': '60' } },
      ),
    ),
  )
  await expect(readApi('/api/collaborators')).rejects.toMatchObject({
    code: 'operation_error',
    reason: 'github_unavailable',
    status: 429,
    retryAfter: '60',
  })
})
