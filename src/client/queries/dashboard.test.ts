import { QueryClient } from '@tanstack/react-query'
import { expect, it, vi } from 'vitest'
import { dashboardQueryOptions } from './session'

it('includes the initial project list only on a cold dashboard query', async () => {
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
      '/api/dashboard?projects=1',
      '/api/dashboard',
    ])
  } finally {
    client.clear()
    vi.unstubAllGlobals()
  }
})
