import { describe, expect, it, vi } from 'vitest'
import { isRedirect } from '@tanstack/react-router'
import { Route } from '#/routes/github.$owner.$repo.$branch.$page'

const memberAccess = vi.hoisted(() => vi.fn(() => ({ queryKey: ['grant'] })))
vi.mock('#pagescms/deployment/client', () => ({
  default: {
    ui: {},
    repositoryPages: {
      'example/settings': { label: 'Settings', memberAccess, load: () => {} },
      'example/members': {
        label: 'Members',
        access: 'repository',
        load: () => {},
      },
    },
  },
}))

describe('repository plugin page admission', () => {
  it.each([
    { page: 'settings', manager: true, grant: false, allowed: true, checks: 0 },
    { page: 'settings', manager: false, grant: true, allowed: true, checks: 1 },
    {
      page: 'settings',
      manager: false,
      grant: false,
      allowed: false,
      checks: 1,
    },
    { page: 'members', manager: false, grant: false, allowed: true, checks: 0 },
  ])(
    '$page manager=$manager grant=$grant',
    async ({ page, manager, grant, allowed, checks }) => {
      const loader = Route.options.loader
      if (typeof loader !== 'function') throw new Error('Missing route loader')
      const ensureQueryData = vi
        .fn()
        .mockResolvedValueOnce({
          canViewGitHub: true,
          repository: { canPush: manager },
        })
        .mockResolvedValueOnce({ user: { id: 'signed-in' } })
      const fetchQuery = vi.fn().mockResolvedValue(grant)
      const queryClient = { ensureQueryData, fetchQuery }
      const params = { owner: 'owner', repo: 'repo', branch: 'main', page }
      const result = Promise.resolve().then(() =>
        loader({
          params,
          context: { queryClient, repositoryIdentity: { repoId: '42' } },
        } as unknown as Parameters<typeof loader>[0]),
      )
      if (allowed) await expect(result).resolves.toEqual({ canManage: manager })
      else expect(isRedirect(await result.catch((error) => error))).toBe(true)
      expect(fetchQuery).toHaveBeenCalledTimes(checks)
      if (checks)
        expect(memberAccess).toHaveBeenLastCalledWith(
          {
            owner: 'owner',
            repo: 'repo',
            branch: 'main',
            accountId: 'signed-in',
            repoId: '42',
            canManage: false,
          },
          queryClient,
        )
    },
  )
})
