import type { dashboardData as getDashboardData } from '#/server/services/dashboard'
import { readStartupApi } from '#/client/api/startup'

export async function readDashboard(
  signal?: AbortSignal,
): ReturnType<typeof getDashboardData> {
  return readStartupApi('/api/dashboard?projects=1', signal)
}
