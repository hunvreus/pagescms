import { queryOptions } from '@tanstack/react-query'

import { getAccountSettings, getSharedProjects } from '#/client/api/account'
import { readAuthenticationState } from '#/client/api/authentication'
import { startupReadOptions } from '#/client/api/startup'
import { readDashboard } from '#/client/api/dashboard'

import { queryKeys, queryTimes } from './keys'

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
    // The picker has its own refresh policy after the dashboard mounts.
    queryFn: ({ signal, client, queryKey }) =>
      readDashboard(signal, client.getQueryData(queryKey) === undefined),
    staleTime: queryTimes.minute,
    gcTime: queryTimes.gc,
  })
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
