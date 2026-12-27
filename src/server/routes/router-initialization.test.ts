import { expect, it } from 'vitest'
import { api } from '#/server/routes/index'
import type { RequestServices } from '#/server/context'

// Keep this test isolated so no earlier request can initialize the router.
it('routes GET and POST when the first request is OPTIONS', async () => {
  const services = {
    pluginHandlers: [],
    auth: { handler: (request: Request) => new Response(request.method) },
  } as unknown as RequestServices
  const env = { publicBaseUrl: 'https://cms.test', getServices: () => services }
  const request = (method: string) =>
    api.request('/api/auth/test', { method }, env)

  expect((await request('OPTIONS')).status).toBe(404)
  expect(await (await request('GET')).text()).toBe('GET')
  expect(await (await request('POST')).text()).toBe('POST')
})
