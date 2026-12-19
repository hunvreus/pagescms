import { queryOptions } from '@tanstack/react-query'

import { getAdminDashboard } from '#/client/api/admin'

import { queryKeys, queryTimes } from './keys'

export const adminDashboardKey = [...queryKeys.admin(), 'dashboard'] as const

export function adminDashboardQueryOptions(input: {
  query: string
  page: number
  repoQuery?: string
  repoPage?: number
}) {
  return queryOptions({
    queryKey: [...adminDashboardKey, input] as const,
    queryFn: () => getAdminDashboard(input),
    retry: false,
    refetchOnWindowFocus: false,
    staleTime: 10_000,
    gcTime: queryTimes.gc,
  })
}
