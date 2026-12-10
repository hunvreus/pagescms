import { useEffect } from 'react'
import { msg } from '@lingui/core/macro'
import { translateMessage } from '#/i18n/message'
import { pageTitle } from '#/lib/page-title'
import { createFileRoute, redirect } from '@tanstack/react-router'
import { useQuery } from '@tanstack/react-query'
import { getSignInUrl } from '#/lib/auth-redirect'
import { GitHubReconnectRequiredError } from '#/shared/github-auth-error'

import { RepositoryDashboard } from '#/features/dashboard/repository-dashboard'
import { RepositoryDashboardSkeleton } from '#/features/dashboard/repository-loading'
import { checkConfirmedProfile } from '#/features/account/require-profile'
import {
  authenticationQueryOptions,
  dashboardQueryOptions,
} from '#/client/queries/session'

export const Route = createFileRoute('/')({
  loader: async ({ context, location }) => {
    const auth = await context.queryClient.ensureQueryData(
      authenticationQueryOptions(),
    )
    if (!auth.user)
      throw redirect({ href: getSignInUrl(location.href), replace: true })
    checkConfirmedProfile(auth, location.href)
    return { userId: auth.user.id }
  },
  pendingMs: 120,
  pendingComponent: RepositoryDashboardSkeleton,
  component: Dashboard,
  head: ({ matches }) =>
    pageTitle(
      translateMessage(matches[0].context.i18n, msg({ message: 'Projects' })),
    ),
})

function Dashboard() {
  const { userId } = Route.useLoaderData()
  const { data, error } = useQuery({
    ...dashboardQueryOptions(),
    retry: (failures, failure) =>
      failure.message !== 'Authentication required' &&
      !(failure instanceof GitHubReconnectRequiredError) &&
      failures < 3,
  })
  const sessionExpired = error?.message === 'Authentication required'
  const accountChanged = Boolean(data && data.user.id !== userId)
  useEffect(() => {
    if (sessionExpired)
      window.location.replace(
        getSignInUrl(
          window.location.pathname +
            window.location.search +
            window.location.hash,
        ),
      )
    else if (accountChanged) window.location.reload()
  }, [sessionExpired, accountChanged])
  if (sessionExpired || accountChanged) return null
  if (error && !data) throw error
  return data ? (
    <RepositoryDashboard {...data} />
  ) : (
    <RepositoryDashboard pendingUserId={userId} />
  )
}
