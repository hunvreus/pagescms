import { beforeEach, describe, expect, it, vi } from 'vitest'
import {
  dispatchRepositoryAction,
  loadRepositoryActions,
  readActionRunStatuses,
  manageRepositoryAction,
} from './actions'
import type { Database } from '#/server/db/client'
import { createClient } from '@libsql/client'
import { migrate } from 'drizzle-orm/libsql/migrator'
import { createLibSqlDatabase } from '#/server/db/client'
import { actionRunTable } from '#/server/db/schema'
import { ensureRepositoryIdentity } from '#/server/access/repository-identity'
import { eq } from 'drizzle-orm'

const configuration = vi.hoisted(() => ({ get: vi.fn() }))
vi.mock('#/server/cache/configuration', () => ({
  createConfigurationStore: () => configuration,
}))

describe('repository action discovery', () => {
  beforeEach(() => {
    configuration.get.mockResolvedValue({
      object: {
        actions: [{ name: 'deploy', label: 'Deploy', workflow: 'deploy.yml' }],
      },
    })
  })

  it('authorizes and lists configured actions without reading or synchronizing runs', async () => {
    const select = vi.fn()
    const resolve = vi.fn().mockResolvedValue({ api: {} })
    const result = await loadRepositoryActions({
      database: { select } as unknown as Database,
      cacheDatabase: {} as Database,
      repositoryAccess: { resolve },
      user: {
        id: 'owner',
        name: 'Owner',
        email: 'owner@example.com',
        githubUsername: 'owner',
      },
      owner: 'pagescms',
      repo: 'test',
      branch: 'main',
      includeRuns: false,
    })
    expect(result.actions).toMatchObject([
      { name: 'deploy', workflow: 'deploy.yml' },
    ])
    expect(result.runs).toEqual([])
    expect(resolve).toHaveBeenCalledOnce()
    expect(select).not.toHaveBeenCalled()
  })

  it('does not bypass repository access when runs are omitted', async () => {
    await expect(
      loadRepositoryActions({
        database: {} as Database,
        cacheDatabase: {} as Database,
        repositoryAccess: {
          resolve: vi.fn().mockRejectedValue(new Error('Access denied')),
        },
        user: {
          id: 'owner',
          name: 'Owner',
          email: 'owner@example.com',
          githubUsername: 'owner',
        },
        owner: 'pagescms',
        repo: 'test',
        branch: 'main',
        includeRuns: false,
      }),
    ).rejects.toThrow('Access denied')
  })

  it.each(['user', 'installation'] as const)(
    'uses repository admission for dispatch and cancellation with a linked GitHub account (%s)',
    async (tokenSource) => {
      const client = createClient({ url: 'file::memory:' })
      try {
        const database = createLibSqlDatabase(client)
        await migrate(database, { migrationsFolder: './drizzle' })
        const identity = await ensureRepositoryIdentity(database, {
          owner: 'pagescms',
          repo: 'test',
        })
        const api = {
          getRefSha: async () => 'sha',
          dispatchWorkflow: vi
            .fn()
            .mockRejectedValueOnce(new Error('GitHub unavailable'))
            .mockResolvedValueOnce({
              id: 123,
              htmlUrl: 'https://github.com/pagescms/test/actions/runs/123',
            })
            .mockResolvedValueOnce({
              id: 456,
              htmlUrl: 'https://github.com/pagescms/test/actions/runs/456',
            })
            .mockResolvedValueOnce(null),
          cancelWorkflowRun: vi.fn(async () => undefined),
        }
        const input = {
          database,
          cacheDatabase: database,
          repositoryAccess: {
            resolve: async () => ({
              api,
              tokenSource,
              identity: { applicationId: identity.id },
            }),
          } as never,
          user: {
            id: 'owner',
            name: 'Owner',
            email: 'owner@example.com',
            githubUsername: 'owner',
          },
          owner: 'pagescms',
          repo: 'test',
          branch: 'main',
          allowCollaboratorExecution: true,
          actionName: 'deploy',
          inputs: {},
          context: {
            type: 'repository' as const,
            name: null,
            path: null,
            data: {},
          },
        }
        await expect(dispatchRepositoryAction(input)).rejects.toThrow(
          'GitHub unavailable',
        )
        expect(await database.select().from(actionRunTable)).toMatchObject([
          {
            repositoryId: identity.id,
            status: 'completed',
            conclusion: 'failure',
            failure: { message: 'GitHub unavailable' },
          },
        ])
        const queued = await dispatchRepositoryAction(input)
        const manager = tokenSource === 'user'
        expect(queued).toMatchObject({
          status: 'queued',
          workflowRunId: 123,
          htmlUrl: 'https://github.com/pagescms/test/actions/runs/123',
          canCancel: true,
          canRerun: manager,
        })
        await database
          .update(actionRunTable)
          .set({ checkedAt: new Date() })
          .where(eq(actionRunTable.id, queued.id))
        const otherUser = { ...input.user, id: 'other' }
        const otherRun = {
          ...input,
          user: otherUser,
          runId: queued.id,
          intent: 'cancel' as const,
        }
        const statuses = await readActionRunStatuses({
          ...input,
          user: otherUser,
          runIds: [queued.id],
          isRepositoryManager: manager,
          allowCollaboratorExecution: false,
        })
        expect(statuses.runs[0]).toMatchObject({
          canCancel: manager,
          canRerun: manager,
        })
        if (!manager) {
          await expect(manageRepositoryAction(otherRun)).rejects.toThrow(
            'You can only cancel your own action runs',
          )
          expect(api.cancelWorkflowRun).not.toHaveBeenCalled()
        }
        await expect(
          manageRepositoryAction({
            ...otherRun,
            user: manager ? otherUser : input.user,
          }),
        ).resolves.toMatchObject({
          status: 'completed',
          conclusion: 'cancelled',
        })
        expect(api.cancelWorkflowRun).toHaveBeenCalledExactlyOnceWith(
          'pagescms',
          'test',
          123,
        )

        const rerun = await manageRepositoryAction({
          ...input,
          runId: queued.id,
          intent: 'rerun',
        })
        expect(rerun).toMatchObject({
          status: 'queued',
          workflowRunId: 456,
          htmlUrl: 'https://github.com/pagescms/test/actions/runs/456',
        })
        const [storedRerun] = await database
          .select()
          .from(actionRunTable)
          .where(eq(actionRunTable.id, rerun.id))
        expect(storedRerun).toMatchObject({
          workflowRunId: 456,
          payload: { rerunOfActionRunId: queued.id },
        })

        const untracked = await dispatchRepositoryAction(input)
        expect(untracked).toMatchObject({
          status: 'completed',
          conclusion: 'tracking_unavailable',
          workflowRunId: null,
          canCancel: false,
          canRerun: false,
          completedAt: null,
        })
        await expect(
          manageRepositoryAction({
            ...input,
            runId: untracked.id,
            intent: 'rerun',
          }),
        ).rejects.toThrow('Run status unavailable')
        expect(api.dispatchWorkflow).toHaveBeenCalledTimes(4)
      } finally {
        client.close()
      }
    },
  )
})
