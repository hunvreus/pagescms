import { queryOptions } from '@tanstack/react-query'

import { getAccountSettings, getSharedProjects } from '#/client/api/account'
import { readAuthenticationState } from '#/client/api/authentication'
import { startupReadOptions } from '#/client/api/startup'
import { readDashboard } from '#/client/api/dashboard'

import { queryKeys, queryTimes } from './keys'
import type { QueryClient } from '@tanstack/react-query'

export function authenticationQueryOptions() {
  return queryOptions({
    queryKey: queryKeys.session(),
    ...startupReadOptions,
    queryFn: ({ signal }) => readAuthenticationState(signal),
    staleTime: Infinity,
    refetchOnWindowFocus: false,
    gcTime: Infinity,
  })
}

export function dashboardQueryOptions() {
  return queryOptions({
    queryKey: queryKeys.dashboard(),
    ...startupReadOptions,
    queryFn: ({ signal }) => readDashboard(signal),
    staleTime: queryTimes.minute,
    gcTime: queryTimes.gc,
  })
}

// The router owns this request only until the dashboard subscribes.
export async function prefetchDashboard(
  client: QueryClient,
  signal: AbortSignal,
) {
  const query = dashboardQueryOptions()
  const filter = { queryKey: query.queryKey, exact: true }
  if (signal.aborted || client.isFetching(filter)) return

  // Cancellation restores the previous state. Don't revive an earlier visit's error.
  const state = client.getQueryState(query.queryKey)
  if (state?.status === 'error' && state.data === undefined)
    client.removeQueries({ ...filter, type: 'inactive' })

  const cancel = () => {
    void client.cancelQueries({ ...filter, type: 'inactive' })
  }
  signal.addEventListener('abort', cancel)
  try {
    await client.prefetchQuery(query)
  } finally {
    signal.removeEventListener('abort', cancel)
  }
}

export function accountSettingsQueryOptions() {
  return queryOptions({
    queryKey: queryKeys.settings(),
    queryFn: () => getAccountSettings(),
    staleTime: queryTimes.minute,
    gcTime: queryTimes.gc,
  })
}

export function sharedProjectsQueryOptions(accountId: string) {
  return queryOptions({
    queryKey: [...queryKeys.settings(), 'shared-projects', accountId],
    queryFn: ({ signal }) => getSharedProjects(accountId, signal),
    enabled: Boolean(accountId),
    staleTime: queryTimes.minute,
    gcTime: queryTimes.gc,
  })
}
