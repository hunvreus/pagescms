import { useEffect } from 'react'
import { msg } from '@lingui/core/macro'
import { translateMessage } from '#/i18n/message'
import { pageTitle } from '#/lib/page-title'
import { createFileRoute, redirect } from '@tanstack/react-router'
import { useQuery, useQueryErrorResetBoundary } from '@tanstack/react-query'
import { getSignInUrl } from '#/lib/auth-redirect'
import {
  findRepositoryTemplate,
  templateSearch,
} from '#/shared/repository-templates'
import { GitHubCredentialError } from '#/shared/github-auth-error'

import { RepositoryDashboard } from '#/features/dashboard/repository-dashboard'
import { RepositoryDashboardSkeleton } from '#/features/dashboard/repository-loading'
import { checkConfirmedProfile } from '#/features/account/require-profile'
import {
  authenticationQueryOptions,
  dashboardQueryOptions,
  prefetchDashboard,
} from '#/client/queries/session'

export const Route = createFileRoute('/')({
  validateSearch: templateSearch,
  loader: async ({ context, location, preload, abortController }) => {
    const auth = await context.queryClient.ensureQueryData(
      authenticationQueryOptions(),
    )
    if (!auth.user)
      throw redirect({ href: getSignInUrl(location.href), replace: true })
    checkConfirmedProfile(auth, location.href)
    // Overlap the first read with route rendering, after both account checks.
    if (!preload)
      void prefetchDashboard(context.queryClient, abortController.signal)
    return { userId: auth.user.id, githubAvailable: auth.methods.github }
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
  const { userId, githubAvailable } = Route.useLoaderData()
  const { template } = Route.useSearch()
  const { isReset } = useQueryErrorResetBoundary()
  const { data, error, refetch, isFetching } = useQuery({
    ...dashboardQueryOptions(),
    // A failed prefetch already exhausted its retries. Honor an explicit retry.
    retryOnMount: isReset(),
    throwOnError: (cause, query) =>
      cause instanceof GitHubCredentialError && query.state.data === undefined,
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
  const recovery = error
    ? { error, retrying: isFetching, onRetry: () => void refetch() }
    : undefined
  return data ? (
    <RepositoryDashboard
      {...data}
      recovery={recovery}
      githubAvailable={githubAvailable}
      template={findRepositoryTemplate(template)}
    />
  ) : (
    <RepositoryDashboard pendingUserId={userId} recovery={recovery} />
  )
}
