import { QueryClient, QueryObserver } from '@tanstack/react-query'
import { expect, it, vi } from 'vitest'
import { dashboardQueryOptions, prefetchDashboard } from './session'

it('keeps project listing separate on both cold dashboard loads and refreshes', async () => {
  const client = new QueryClient()
  const fetcher = vi.fn(async (_url: string) =>
    Response.json({ accounts: [], user: { id: 'user' } }),
  )
  vi.stubGlobal('fetch', fetcher)
  try {
    const query = dashboardQueryOptions()
    await client.fetchQuery(query)
    await client.invalidateQueries({ queryKey: query.queryKey })
    await client.fetchQuery(query)
    expect(fetcher.mock.calls.map(([url]) => url)).toEqual([
      '/api/dashboard',
      '/api/dashboard',
    ])
  } finally {
    client.clear()
    vi.unstubAllGlobals()
  }
})

it.each([true, false])(
  'cancels a dashboard prefetch only before mount (mounted: %s)',
  async (mounted) => {
    const client = new QueryClient()
    const controller = new AbortController()
    let release!: () => void
    const waiting = new Promise<void>((resolve) => {
      release = resolve
    })
    const fetcher = vi.fn(async (_url: string, _init: RequestInit) => {
      await waiting
      return Response.json({ accounts: [], user: { id: 'u' } })
    })
    vi.stubGlobal('fetch', fetcher)
    const prefetch = prefetchDashboard(client, controller.signal)
    const observer = new QueryObserver(client, dashboardQueryOptions())
    const unsubscribe = mounted ? observer.subscribe(() => {}) : undefined
    try {
      controller.abort()
      expect(fetcher).toHaveBeenCalledOnce()
      expect(fetcher.mock.calls[0][1].signal?.aborted).toBe(!mounted)
      release()
      await prefetch
      expect(
        Boolean(client.getQueryData(dashboardQueryOptions().queryKey)),
      ).toBe(mounted)
    } finally {
      release()
      unsubscribe?.()
      client.clear()
      vi.unstubAllGlobals()
    }
  },
)

it('does not restore a previous credential error when a return visit is cancelled', async () => {
  const client = new QueryClient()
  const query = dashboardQueryOptions()
  const controller = new AbortController()
  const fetcher = vi
    .fn(async () => Response.json({ accounts: [], user: { id: 'u' } }))
    .mockResolvedValueOnce(
      Response.json({ code: 'github_reconnect_required' }, { status: 403 }),
    )
  vi.stubGlobal('fetch', fetcher)
  try {
    await prefetchDashboard(client, new AbortController().signal)
    expect(client.getQueryState(query.queryKey)?.status).toBe('error')

    const returning = prefetchDashboard(client, controller.signal)
    controller.abort()
    await returning

    // Mounting with retryOnMount disabled must still start a fresh request.
    const observer = new QueryObserver(client, {
      ...query,
      retryOnMount: false,
    })
    const unsubscribe = observer.subscribe(() => {})
    try {
      expect(observer.getCurrentResult().isFetching).toBe(true)
      await vi.waitFor(() =>
        expect(observer.getCurrentResult().isSuccess).toBe(true),
      )
      expect(fetcher).toHaveBeenCalledTimes(3)
    } finally {
      unsubscribe()
    }
  } finally {
    client.clear()
    vi.unstubAllGlobals()
  }
})
