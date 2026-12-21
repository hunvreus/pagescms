import {
  createRequestServicesAccessorForRequest,
  getPluginHandlers,
  getPublicBaseUrl,
} from 'virtual:pagescms-request-services-bootstrap'
import { matchPluginHandler } from '#/plugins/compose.server'
import { api } from '#/server/routes/index'
import { getRequestId, logServerEvent, withRequestId } from './http'

export default {
  handlesRequest(request: Request) {
    const path = new URL(request.url).pathname
    return (
      path.startsWith('/api/') ||
      Boolean(matchPluginHandler(getPluginHandlers(), path))
    )
  },
  async fetch(
    request: Request,
    waitUntil?: (promise: Promise<unknown>) => void,
  ) {
    const path = new URL(request.url).pathname

    const requestId = getRequestId(request)
    const startedAt = Date.now()
    const responseHeaders = new Headers()
    let errorName: string | undefined
    const response = await api.fetch(request, {
      get publicBaseUrl() {
        return getPublicBaseUrl()
      },
      getServices: createRequestServicesAccessorForRequest(
        request,
        responseHeaders,
        waitUntil,
      ),
      requestId,
      recordFailure(error) {
        errorName = error.name
      },
    })
    const durationMs = Date.now() - startedAt
    if (response.status >= 500 || durationMs >= 5000)
      logServerEvent(response.status >= 500 ? 'error' : 'info', {
        event: response.status >= 500 ? 'request_failed' : 'request_slow',
        errorName,
        requestId,
        handlerType: 'api',
        method: request.method,
        path: path.startsWith('/api/plugins/')
          ? '/api/plugins'
          : path.startsWith('/api/auth/')
            ? '/api/auth'
            : path.startsWith('/api/')
              ? path
              : 'plugin',
        status: response.status,
        durationMs,
      })
    const result = withRequestId(response, requestId)
    if (result.headers.get('content-type')?.startsWith('text/html')) {
      result.headers.set('x-frame-options', 'DENY')
      result.headers.append('content-security-policy', "frame-ancestors 'none'")
    }
    for (const cookie of responseHeaders.getSetCookie())
      result.headers.append('set-cookie', cookie)
    return result
  },
}
