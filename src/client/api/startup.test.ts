import { afterEach, expect, it, vi } from 'vitest'
import { readStartupApi, startupReadOptions } from './startup'
import { ApiUnavailableError } from './index'

afterEach(() => {
  vi.useRealTimers()
  vi.unstubAllGlobals()
})

it.each([
  [502, null, true],
  [503, { code: 'operation_error', message: 'Service unavailable' }, true],
  [503, { code: 'github_refresh_failed' }, false],
  [403, { code: 'github_reconnect_required' }, false],
  [401, null, false],
  [429, null, false],
] as const)('limits retries for a %i response', async (status, body, retry) => {
  vi.stubGlobal('fetch', async () => Response.json(body, { status }))
  const failure = await readStartupApi<never>('/api/dashboard').catch(
    (error: Error) => error,
  )
  expect(startupReadOptions.retry(0, failure)).toBe(retry)
  expect(startupReadOptions.retry(1, failure)).toBe(false)
})

it('bounds a stalled response body even if headers have arrived', async () => {
  vi.useFakeTimers()
  vi.stubGlobal('fetch', async (_url: string, { signal }: RequestInit) => {
    const response = Response.json({})
    vi.spyOn(response, 'json').mockImplementation(
      () =>
        new Promise((_, reject) => {
          signal?.addEventListener('abort', () => reject(signal.reason))
        }),
    )
    return response
  })
  const failure = expect(readStartupApi('/api/session')).rejects.toBeInstanceOf(
    ApiUnavailableError,
  )
  await vi.advanceTimersByTimeAsync(10_000)
  await failure
  expect(vi.getTimerCount()).toBe(0)
})

it('does not retry a canceled request when switching project owners', async () => {
  vi.useFakeTimers()
  const controller = new AbortController()
  vi.stubGlobal(
    'fetch',
    (_url: string, { signal }: RequestInit) =>
      new Promise((_, reject) => {
        signal?.addEventListener('abort', () => reject(signal.reason))
      }),
  )
  const pending = readStartupApi<never>(
    '/api/repositories',
    controller.signal,
  ).catch((error: Error) => error)
  controller.abort()
  const error = await pending
  expect(error.name).toBe('AbortError')
  expect(startupReadOptions.retry(0, error)).toBe(false)
  expect(vi.getTimerCount()).toBe(0)
})

it('keeps caller cancellation when a failed response body is stalled', async () => {
  const controller = new AbortController()
  vi.stubGlobal('fetch', async () => {
    const response = new Response(null, { status: 503 })
    vi.spyOn(response, 'json').mockImplementation(async () => {
      controller.abort()
      throw controller.signal.reason
    })
    return response
  })
  await expect(
    readStartupApi('/api/dashboard', controller.signal),
  ).rejects.toMatchObject({ name: 'AbortError' })
})
