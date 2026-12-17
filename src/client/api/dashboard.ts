import type { dashboardData as getDashboardData } from '#/server/services/dashboard'
import { readStartupApi } from '#/client/api/startup'

export async function readDashboard(
  signal: AbortSignal,
  includeProjects: boolean,
): ReturnType<typeof getDashboardData> {
  return readStartupApi(
    includeProjects ? '/api/dashboard?projects=1' : '/api/dashboard',
    signal,
  )
}
