import { expect, it } from 'vitest'
import { createAccessPolicyGateway } from '#/server/access/policy'
import { readRepository } from './repository'
import type { ServiceContext } from './context'
import type { AccessPolicy } from '#/server/access/policy'

const configuration = {
  actions: [{ name: 'publish' }],
  content: [
    { name: 'posts', type: 'collection', actions: [{ name: 'preview' }] },
  ],
  media: [{ name: 'images', actions: [{ name: 'optimize' }] }],
}
const previewOnly: AccessPolicy = {
  authorize: async () => ({ allowed: true }),
  discover: async ({ operation, resources }) =>
    operation === 'action.run'
      ? {
          visibility: 'filtered',
          resources: resources.filter(({ name }) => name === 'preview'),
        }
      : { visibility: 'all' },
}
it.each([
  {
    tokenSource: 'installation',
    policy: undefined,
    expected: ['publish', 'preview', 'optimize'],
  },
  { tokenSource: 'installation', policy: previewOnly, expected: ['preview'] },
  { tokenSource: 'user', policy: undefined, expected: [] },
])(
  'projects runnable actions for $tokenSource access as $expected',
  async ({ tokenSource, policy, expected }) => {
    const repository = { defaultBranch: 'main', canPush: false }
    const services = {
      access: createAccessPolicyGateway({ policy }),
      repositoryAccess: {
        resolve: async () => ({ tokenSource, repository, membershipId: '7' }),
      },
      repositories: {
        openRepository: async () => ({
          repository,
          configuration: { object: configuration },
        }),
      },
    } as unknown as ServiceContext
    const result = await readRepository(
      services,
      {
        id: 'editor',
        name: 'Editor',
        email: 'editor@example.test',
        emailVerified: true,
        githubUsername: 'linked',
      },
      { owner: 'owner', repo: 'site', branch: 'main' },
    )
    expect(result.runnableRepositoryActions).toEqual(expected)
  },
)
