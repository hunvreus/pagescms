import { expect, it, vi } from 'vitest'
import { createAccessPolicyGateway } from '#/server/access/policy'
import {
  manageActionRun,
  readRecentActionRuns,
  readActions,
  runRepositoryAction,
} from '#/server/services/actions'
import type { ServiceContext } from '#/server/services/context'

const f = vi.hoisted(() => ({ read: vi.fn(), run: vi.fn() }))
vi.mock(import('#/server/actions/actions'), async (importOriginal) => ({
  ...(await importOriginal()),
  loadRepositoryActions: f.read,
  loadRecentActionRuns: f.read,
  readActionRunStatuses: f.read,
  dispatchRepositoryAction: f.run,
  manageRepositoryAction: f.run,
  readActionRunName: async () => 'publish',
}))
vi.mock('#/server/access/repository-policy', () => ({
  resolveRepositoryPrincipal: async () => ({
    type: 'collaborator',
    id: 'user',
    membershipId: '7',
    repositoryIdentity: {
      source: 'github.com',
      externalId: '42',
      ownerId: '20',
    },
  }),
}))

const user = {
  id: 'user',
  name: 'User',
  email: 'u@example.test',
  emailVerified: true,
  githubUsername: null,
}
const data = { owner: 'o', repo: 'r', branch: 'main' }

it('binds action reads and dispatches to the admitted ID without a client ID', async () => {
  f.read.mockResolvedValue({
    actions: [],
    runs: [{ actionName: 'build', canCancel: true, canRerun: true }],
  })
  f.run.mockResolvedValue({})
  const services = {
    access: createAccessPolicyGateway({}),
    repositoryAccess: {},
    database: {},
    cacheDatabase: {},
  } as unknown as ServiceContext
  expect((await readActions(services, user, data)).runs).toMatchObject([
    { actionName: 'build', canCancel: false, canRerun: false },
  ])
  await runRepositoryAction(services, user, {
    ...data,
    actionName: 'build',
    inputs: {},
    context: { type: 'repository', name: null, path: null, data: {} },
  })
  expect(f.read).toHaveBeenCalledWith(expect.objectContaining({ repoId: '42' }))
  expect(f.run).toHaveBeenCalledWith(
    expect.objectContaining({ repoId: '42', allowCollaboratorExecution: true }),
  )
})

it('checks the named action on the requested branch before dispatch', async () => {
  const authorize = vi.fn(async () => ({
    allowed: false as const,
    reason: 'permission_denied' as const,
  }))
  const services = {
    access: createAccessPolicyGateway({ policy: { authorize } }),
  } as ServiceContext
  f.run.mockClear()
  await expect(
    runRepositoryAction(services, user, {
      ...data,
      actionName: 'publish',
      inputs: {},
    }),
  ).rejects.toThrow('permission_denied')
  expect(authorize).toHaveBeenCalledWith(
    expect.objectContaining({
      operation: 'action.run',
      principal: expect.objectContaining({
        type: 'collaborator',
        membershipId: '7',
      }),
      target: expect.objectContaining({ branch: 'main' }),
      facts: { action: 'publish' },
    }),
  )
  expect(f.run).not.toHaveBeenCalled()
})

it.each([
  {
    delegated: true,
    allowedActions: ['publish'],
    conclusion: null,
    expected: true,
  },
  {
    delegated: true,
    allowedActions: ['preview'],
    conclusion: null,
    expected: false,
  },
  {
    delegated: false,
    allowedActions: ['publish'],
    conclusion: null,
    expected: false,
  },
  {
    delegated: true,
    allowedActions: ['publish'],
    conclusion: 'tracking_unavailable',
    expected: false,
  },
])(
  'returns consistent rerun permission on dispatch, cancel and poll ($delegated, $allowedActions)',
  async ({ delegated, allowedActions, conclusion, expected }) => {
    const access = createAccessPolicyGateway({
      policy: {
        authorize: async ({ operation }) => ({
          allowed: true,
          grant: {
            delegatedOperations:
              delegated &&
              (operation === 'repository.read' || operation === 'action.rerun')
                ? ['action.cancel', 'action.rerun']
                : ['action.cancel'],
          },
        }),
        discover: async ({ operation, target, resources }) =>
          operation === 'action.rerun'
            ? {
                visibility: 'filtered',
                resources: resources.filter(
                  ({ name }) =>
                    target?.branch === data.branch &&
                    allowedActions.includes(name),
                ),
              }
            : { visibility: 'all' },
      },
    })
    const services = { access } as ServiceContext
    const run = {
      id: 9,
      actionName: 'publish',
      conclusion,
      canRerun: !expected,
    }
    f.run.mockResolvedValue(run)
    f.read.mockResolvedValue({
      actions: [],
      runs: [{ ...run, canRerun: conclusion !== 'tracking_unavailable' }],
    })
    const dispatched = await runRepositoryAction(services, user, {
      ...data,
      actionName: 'publish',
      inputs: {},
    })
    const cancelled = await manageActionRun(services, user, {
      ...data,
      runId: 9,
      intent: 'cancel',
    })
    const polled = await readActions(services, user, { ...data, runIds: [9] })
    expect([
      dispatched.canRerun,
      cancelled.canRerun,
      polled.runs[0].canRerun,
    ]).toEqual([expected, expected, expected])
  },
)

it('still dispatches when the rerun permission lookup is unavailable', async () => {
  const services = {
    access: createAccessPolicyGateway({
      policy: {
        authorize: async ({ operation }) => {
          if (operation === 'repository.read') throw new Error('Unavailable')
          return { allowed: true }
        },
      },
    }),
  } as ServiceContext
  f.run.mockResolvedValue({ id: 9 })
  await expect(
    runRepositoryAction(services, user, {
      ...data,
      actionName: 'publish',
      inputs: {},
    }),
  ).resolves.toEqual({ id: 9, canRerun: false })
})

it.each(['action.read', 'entry.read'] as const)(
  'requires %s before returning entry action history',
  async (denied) => {
    const authorize = vi.fn(async (request: { operation: string }) =>
      request.operation === denied
        ? { allowed: false as const, reason: 'permission_denied' as const }
        : { allowed: true as const },
    )
    const services = {
      access: createAccessPolicyGateway({ policy: { authorize } }),
    } as ServiceContext
    f.read.mockClear()
    await expect(
      readRecentActionRuns(services, user, {
        ...data,
        actionName: 'publish',
        type: 'entry',
        name: 'posts',
        path: 'posts/a.md',
      }),
    ).rejects.toThrow('permission_denied')
    expect(authorize).toHaveBeenCalledWith(
      expect.objectContaining(
        denied === 'action.read'
          ? { operation: denied, facts: { action: 'publish' } }
          : {
              operation: denied,
              target: expect.objectContaining({
                collection: 'posts',
                path: 'posts/a.md',
                branch: 'main',
              }),
            },
      ),
    )
    expect(f.read).not.toHaveBeenCalled()
  },
)
