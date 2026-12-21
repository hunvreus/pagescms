import { afterEach, expect, it, vi } from 'vitest'
import { getContext } from './root-provider'
import { queryKeys } from '#/client/queries/keys'
import { bindApiAccount } from '#/client/api/index'
import {
  trackRecentRepository,
  readRecentRepositories,
} from '#/features/dashboard/recent-repositories'

afterEach(() => {
  vi.unstubAllGlobals()
  bindApiAccount(() => undefined)
})
it('clears the matching account and repository only for confirmed plugin admission denials', async () => {
  const storage = new Map<string, string>()
  const localStorage = {
    getItem: (key: string) => storage.get(key) ?? null,
    setItem: (key: string, value: string) => storage.set(key, value),
  }
  vi.stubGlobal('window', { localStorage })
  vi.stubGlobal('localStorage', localStorage)
  const { queryClient } = getContext()
  const repository = {
    owner: 'org',
    repo: 'site',
    repoId: '42',
    branch: 'main',
    source: 'github.com',
  }
  queryClient.setQueryData(queryKeys.session(), { user: { id: 'alice' } })
  for (const id of ['alice', 'bob']) trackRecentRepository(id, repository)
  const key = queryKeys.repository(repository)
  queryClient.setQueryData(key, 'cached')
  const deny = async (scope: string) =>
    queryClient.prefetchQuery({
      queryKey: ['plugin', scope],
      retry: false,
      queryFn: async () => {
        throw Object.assign(new Error('Denied'), {
          status: 403,
          data: {
            code: 'access_denied',
            accountId: 'alice',
            reason: 'permission_denied',
            scope,
            repository,
          },
        })
      },
    })
  await deny('action')
  await deny('repository_unverified')
  expect(readRecentRepositories('alice')).toHaveLength(1)
  expect(queryClient.getQueryData(key)).toBe('cached')
  await deny('repository')
  expect(readRecentRepositories('alice')).toHaveLength(0)
  expect(readRecentRepositories('bob')).toHaveLength(1)
  expect(queryClient.getQueryData(key)).toBeUndefined()
  queryClient.clear()
})
