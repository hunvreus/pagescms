import { QueryCache, QueryClient } from '@tanstack/react-query'
import {
  forgetRecentRepository,
  readRecentRepositories,
} from '#/features/dashboard/recent-repositories'
import { bindApiAccount, repositoryDenial } from '#/client/api/index'
import type { DeniedRepository } from '#/client/api/index'
import { queryKeys } from '#/client/queries/keys'
import type { AuthenticationState } from '#/lib/authentication'

export function getContext() {
  const queryClient = new QueryClient({
    // Plugin queries can use their own fetcher. Only act on the same explicit
    // repository denial as core, never a bare permission or provider error.
    queryCache: new QueryCache({
      onError(error) {
        if (
          !(error instanceof Error) ||
          !('status' in error) ||
          error.status !== 403 ||
          !('data' in error)
        )
          return
        const denial = repositoryDenial(error.data)
        if (denial?.confirmed && denial.accountId === currentAccount())
          forgetAccess(denial.accountId, denial.repository)
      },
    }),
    defaultOptions: {
      mutations: { networkMode: 'always', retry: false },
      queries: {
        gcTime: 5 * 60 * 1000,
        staleTime: 30 * 1000,
      },
    },
  })

  function currentAccount(): string | undefined {
    return queryClient.getQueryData<AuthenticationState>(queryKeys.session())
      ?.user?.id
  }
  function forgetAccess(account: string, repository: DeniedRepository) {
    const { owner, repo } = repository
    const id =
      repository.repoId ??
      readRecentRepositories(account).find(
        (entry) =>
          entry.source === 'github.com' &&
          entry.owner.toLowerCase() === owner.toLowerCase() &&
          entry.repo.toLowerCase() === repo.toLowerCase(),
      )?.repoId
    if (id) forgetRecentRepository(account, id)
    // Leave mounted editors and their local drafts intact.
    for (const ref of [
      { owner, repo },
      ...(id ? [{ owner, repo, repoId: id }] : []),
    ]) {
      const queryKey = queryKeys.repository(ref)
      queryClient.removeQueries({
        queryKey,
        type: 'inactive',
        fetchStatus: 'idle',
      })
      void queryClient.invalidateQueries({ queryKey, refetchType: 'none' })
    }
  }
  bindApiAccount(currentAccount, forgetAccess)

  return {
    queryClient,
  }
}
