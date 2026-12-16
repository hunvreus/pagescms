import { ApiTransportError, ApiUnavailableError, readApi } from './index'

// Keep the deadline active through body consumption. A query cancellation
// (for example, switching accounts) must not be retried as a timeout.
export async function readStartupApi<T>(url: string, signal?: AbortSignal) {
  const controller = new AbortController()
  const cancel = () => controller.abort()
  signal?.throwIfAborted()
  signal?.addEventListener('abort', cancel, { once: true })
  const timer = setTimeout(cancel, 10_000)
  try {
    return await readApi<T>(url, { signal: controller.signal })
  } catch (cause) {
    signal?.throwIfAborted()
    if (controller.signal.aborted)
      throw new ApiUnavailableError('Request timed out', { cause })
    throw cause
  } finally {
    clearTimeout(timer)
    signal?.removeEventListener('abort', cancel)
  }
}

export const startupReadOptions = {
  // Don't leave a query paused on a stale navigator.onLine value.
  networkMode: 'always',
  refetchOnReconnect: true,
  retry: (failures: number, error: Error) =>
    failures < 1 &&
    (error instanceof ApiTransportError ||
      error instanceof ApiUnavailableError),
} as const
