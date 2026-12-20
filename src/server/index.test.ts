import { afterEach, expect, it, vi } from 'vitest'
import app from './index'
import { api } from './routes/index'

const { accessor } = vi.hoisted(() => ({ accessor: vi.fn() }))

vi.mock('virtual:pagescms-request-services-bootstrap', () => ({
  createRequestServicesAccessorForRequest: accessor,
  getPublicBaseUrl: () => 'https://cms.test',
  getPluginHandlers: () => [],
}))

vi.mock('#/server/routes/index', () => ({
  api: { fetch: vi.fn(async () => new Response('ok')) },
}))

it('passes the request-specific background lifecycle hook to services', async () => {
  const request = new Request('https://example.com/api/health')
  const waitUntil = vi.fn()
  const response = await app.fetch(request, waitUntil)

  expect(response.status).toBe(200)
  expect(accessor).toHaveBeenCalledWith(request, expect.any(Headers), waitUntil)
})

afterEach(() => vi.restoreAllMocks())
it('records a slow request once without including private URL parameters', async () => {
  const log = vi.spyOn(console, 'log').mockImplementation(() => {})
  vi.spyOn(Date, 'now').mockReturnValueOnce(10).mockReturnValueOnce(5010)
  const response = await app.fetch(
    new Request('https://cms.test/api/repository?repo=private'),
  )
  expect(log).toHaveBeenCalledOnce()
  expect(JSON.parse(log.mock.calls[0][0] as string)).toEqual({
    event: 'request_slow',
    handlerType: 'api',
    requestId: response.headers.get('x-request-id'),
    durationMs: 5000,
    method: 'GET',
    status: 200,
    path: '/api/repository',
  })
})
it('records failed plugin requests once without private paths or error text', async () => {
  const log = vi.spyOn(console, 'error').mockImplementation(() => {})
  vi.mocked(api.fetch).mockImplementationOnce(async (_request, env) => {
    if (env && 'recordFailure' in env)
      env.recordFailure?.(new Error('private text'))
    return new Response(null, { status: 500 })
  })
  await app.fetch(new Request('https://cms.test/api/plugins/example/private'))
  expect(log).toHaveBeenCalledOnce()
  expect(JSON.parse(log.mock.calls[0][0] as string)).toMatchObject({
    event: 'request_failed',
    errorName: 'Error',
    status: 500,
    path: '/api/plugins',
  })
  expect(log.mock.calls[0][0]).not.toContain('private')
})
