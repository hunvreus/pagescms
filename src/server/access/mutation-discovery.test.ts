import { expect, it, vi } from 'vitest'
import { createRepositoryAccessService } from './repository'
import type { Database } from '#/server/db/client'
import type { GitHubApi } from '#/server/github/api'

const user = { id: 'u', email: 'writer@example.com', githubUsername: 'writer' }
const project = { owner: 'owner', repo: 'blog', branch: 'main' }
const database = {} as Database

function setup(id: number) {
  const readGitHubAccount = vi.fn(async () => ({
    id: 'linked',
    accessToken: 'test',
    repositoryIdentity: {
      id: 4,
      source: 'github.com',
      externalId: '42',
      ownerId: '99',
      owner: 'owner',
      repo: 'blog',
      configuration: { branch: 'main', row: null },
    },
  }))
  const getRepository = vi.fn(async () => ({
    ...project,
    id,
    ownerId: 99,
    canPush: true,
  }))
  const service = createRepositoryAccessService({
    database,
    cacheDatabase: database,
    githubApp: undefined,
    readGitHubAccount,
    githubApiFactory: () =>
      ({ source: 'github.com', getRepository }) as unknown as GitHubApi,
  })
  return { service, readGitHubAccount, getRepository }
}

it('uses one joined read for a warm mutation and checks GitHub for every write', async () => {
  const { service, readGitHubAccount, getRepository } = setup(42)
  for (const n of [1, 2]) {
    await service.executeMutation(user, project, 'single', async () => {
      const access = await service.resolve(user, 'owner', 'blog', 'main')
      expect(access.identity).toMatchObject({
        applicationId: 4,
        cacheId: 4,
        configuration: { branch: 'main', row: null },
      })
    })
    expect(getRepository).toHaveBeenCalledTimes(n)
    expect(readGitHubAccount).toHaveBeenCalledTimes(n)
  }
  expect(readGitHubAccount).toHaveBeenCalledWith('u', project)
  expect(getRepository).toHaveBeenCalledWith('owner', 'blog', { fresh: true })
})

it('rejects address reuse even without a client repository ID', async () => {
  const { service } = setup(43)
  const save = vi.fn()
  await expect(
    service.executeMutation(user, project, 'single', save),
  ).rejects.toThrow('repository at this address changed')
  expect(save).not.toHaveBeenCalled()
})
