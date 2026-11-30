import { createClient } from '@libsql/client'
import { migrate } from 'drizzle-orm/libsql/migrator'
import { expect, it, vi } from 'vitest'
import { createAccessPolicyGateway } from '#/server/access/policy'
import { loadAccountSettings } from '#/server/account/account'
import type { RequestServices } from '#/server/context'
import { createLibSqlDatabase } from '#/server/db/client'
import {
  collaboratorInviteTable,
  collaboratorTable,
  userTable,
} from '#/server/db/schema'
import { leaveProject, readSharedProjects } from '#/server/services/account'

const user = {
  id: 'editor',
  name: 'Editor',
  email: 'editor@example.test',
  emailVerified: true,
  githubUsername: null,
  image: null,
}

it('leaves one active membership and its invite without affecting another grant or a reinvitation', async () => {
  const client = createClient({ url: 'file::memory:' })
  const database = createLibSqlDatabase(client)
  try {
    await migrate(database, { migrationsFolder: './drizzle' })
    await database
      .insert(userTable)
      .values([
        user,
        { id: 'other', name: 'Other', email: 'other@example.test' },
      ])
    const membership = {
      owner: 'team',
      ownerId: 7,
      type: 'org',
      installationId: 13,
    }
    const linked = {
      ...membership,
      repo: 'alpha',
      repoId: 1,
      email: user.email,
      userId: user.id,
    }
    await database.insert(collaboratorTable).values([
      { ...linked, id: 14 },
      {
        ...membership,
        id: 11,
        repo: 'beta',
        repoId: 2,
        email: user.email.toUpperCase(),
      },
      {
        ...membership,
        id: 12,
        repo: 'pending',
        repoId: 3,
        email: user.email,
        pending: true,
      },
      { ...linked, id: 13, email: 'other@example.test', userId: 'other' },
    ])
    await database.insert(collaboratorInviteTable).values({
      owner: linked.owner,
      repo: linked.repo,
      repoId: linked.repoId,
      email: linked.email,
      token: 'invite',
      expiresAt: new Date(),
    })
    const onCollaboratorLeave = vi.fn(async () => {})
    const services = {
      database,
      access: createAccessPolicyGateway({ required: false }),
      onCollaboratorLeave,
    } as unknown as RequestServices
    const account = { accountId: user.id }
    expect(await readSharedProjects(services, user, account)).toMatchObject([
      { id: 14, repo: 'alpha', repoId: '1' },
      { id: 11, repo: 'beta', repoId: '2' },
    ])
    expect(
      await readSharedProjects(
        services,
        { ...user, emailVerified: false },
        account,
      ),
    ).toMatchObject([{ id: 14 }])
    await expect(
      leaveProject(services, user, { accountId: 'other', id: 13 }),
    ).rejects.toThrow('signed-in account changed')
    await leaveProject(services, user, { ...account, id: 13 })
    await leaveProject(
      services,
      { ...user, emailVerified: false },
      { ...account, id: 11 },
    )
    await leaveProject(services, user, { ...account, id: 14 })
    expect(await database.select().from(collaboratorInviteTable)).toEqual([])
    expect(
      (await database.select().from(collaboratorTable)).map(({ id }) => id),
    ).toEqual([11, 12, 13])
    expect(onCollaboratorLeave).toHaveBeenCalledExactlyOnceWith({
      source: 'github.com',
      membershipId: 14,
      repoId: '1',
      ownerId: '7',
      actorId: user.id,
    })
    const [reinvited] = await database
      .insert(collaboratorTable)
      .values(linked)
      .returning()
    expect(reinvited.id).toBeGreaterThan(14)
    await leaveProject(services, user, { ...account, id: 14 })
    expect(await readSharedProjects(services, user, account)).toMatchObject([
      { id: reinvited.id, repo: 'alpha' },
      { id: 11, repo: 'beta' },
    ])
    expect(onCollaboratorLeave).toHaveBeenCalledTimes(1)
    await leaveProject(services, user, { ...account, id: 11 })
    expect(await readSharedProjects(services, user, account)).toMatchObject([
      { id: reinvited.id },
    ])
  } finally {
    client.close()
  }
})

it('loads Account installations from GitHub independently of collaborator discovery', async () => {
  const client = createClient({ url: 'file::memory:' })
  const database = createLibSqlDatabase(client)
  try {
    await migrate(database, { migrationsFolder: './drizzle' })
    await database.insert(userTable).values(user)
    const repositories = {
      getAccountAccess: vi
        .fn()
        .mockRejectedValue(new Error('Unexpected picker discovery')),
      getGitHubInstallations: vi.fn().mockResolvedValue({
        githubAccountId: 'github-account',
        installations: [
          {
            id: 14,
            repositorySelection: 'selected',
            account: { login: 'github-org', type: 'Organization' },
          },
        ],
      }),
    }
    expect(
      await loadAccountSettings({
        database,
        repositories:
          repositories as unknown as RequestServices['repositories'],
        user,
        isAdmin: false,
      }),
    ).toMatchObject({ accounts: [{ login: 'github-org', installationId: 14 }] })
    expect(repositories.getGitHubInstallations).toHaveBeenCalledExactlyOnceWith(
      user.id,
    )
    expect(repositories.getAccountAccess).not.toHaveBeenCalled()
  } finally {
    client.close()
  }
})
