import type { DatabaseStatement } from '#/server/db/core'
import { ADMIN_PAGE_SIZE } from '#/shared/requests/admin'
import { executeAtomic } from '#/server/db/core'
import { all, first } from '#/server/db/sql'
import { clearRepositoryReads } from '#/server/cache/repository-read'
import type { Database } from '#/server/db/client'

export async function loadAdminDashboard(
  database: Database,
  cacheDatabase: Database,
  input: { query: string; page: number; repoQuery?: string; repoPage?: number },
) {
  const userFilter = input.query
    ? ' WHERE instr(lower(name), ?) > 0 OR instr(lower(email), ?) > 0 OR instr(lower(github_username), ?) > 0'
    : ''
  const userArgs = input.query
    ? (Array(3).fill(input.query.toLowerCase()) as string[])
    : []
  const repoQuery = input.repoQuery ?? ''
  const repoPage = input.repoPage ?? 1
  const repoFilter = repoQuery
    ? " WHERE instr(lower(owner || '/' || repo), ?) > 0"
    : ''
  const repoArgs = repoQuery ? [repoQuery.toLowerCase()] : []
  // Materialize each page before doing any per-row lookups. A provider-first
  // search would otherwise revisit unrelated GitHub accounts for each user.
  const [counts, cachePresence, users, repoCount, repositories] =
    await Promise.all([
      first<{ users: number; matching?: number }>(
        database,
        userFilter
          ? `SELECT (SELECT count(*) FROM user) AS users, count(*) AS matching FROM user${userFilter}`
          : 'SELECT count(*) AS users FROM user',
        userArgs,
      ),
      first<{
        configurations: number
        content: number
      }>(
        cacheDatabase,
        'SELECT EXISTS(SELECT 1 FROM config) AS configurations, (EXISTS(SELECT 1 FROM cache_file) OR EXISTS(SELECT 1 FROM cache_file_meta)) AS content',
        [],
      ),
      all<{
        id: string
        name: string
        email: string
        emailVerified: number
        githubUsername: string | null
        createdAt: number
        updatedAt: number
        githubLinked: number
      }>(
        database,
        `WITH page AS MATERIALIZED (
           SELECT id, name, email, email_verified AS emailVerified,
                  github_username AS githubUsername, created_at AS createdAt,
                  updated_at AS updatedAt
           FROM user${userFilter}
           ORDER BY created_at DESC, id DESC LIMIT ? OFFSET ?
         )
         SELECT page.*, EXISTS (
           SELECT 1 FROM account INDEXED BY idx_account_userId
           WHERE user_id = page.id AND provider_id = 'github'
         ) AS githubLinked
         FROM page ORDER BY createdAt DESC, id DESC`,
        [...userArgs, ADMIN_PAGE_SIZE, (input.page - 1) * ADMIN_PAGE_SIZE],
      ),
      first<{ count: number }>(
        database,
        `SELECT count(*) AS count FROM repository${repoFilter}`,
        repoArgs,
      ),
      all<{
        source: string
        owner: string
        repo: string
        lastOpenedAt: number | null
        collaborators: number
      }>(
        database,
        `WITH page AS MATERIALIZED (
           SELECT id, source, owner, repo, external_id, owner_id, last_opened_at
           FROM repository${repoFilter}
           ORDER BY last_opened_at DESC, id DESC LIMIT ? OFFSET ?
         )
         SELECT source, owner, repo, last_opened_at AS lastOpenedAt,
           (SELECT count(*) FROM collaborator c
            WHERE c.repo_id = CAST(page.external_id AS integer)
              AND c.owner_id = CAST(page.owner_id AS integer)) AS collaborators
         FROM page ORDER BY last_opened_at DESC, id DESC`,
        [...repoArgs, ADMIN_PAGE_SIZE, (repoPage - 1) * ADMIN_PAGE_SIZE],
      ),
    ])
  const matchingUsers = Number(counts?.matching ?? counts?.users ?? 0)
  const matchingRepositories = Number(repoCount?.count ?? 0)
  return {
    metrics: {
      users: Number(counts?.users ?? 0),
      hasConfigurations: Boolean(cachePresence?.configurations),
      hasContent: Boolean(cachePresence?.content),
    },
    query: input.query,
    pageSize: ADMIN_PAGE_SIZE,
    page: input.page,
    pages: Math.max(1, Math.ceil(matchingUsers / ADMIN_PAGE_SIZE)),
    matchingUsers,
    repositories: repositories.map((repository) => ({
      ...repository,
      lastOpenedAt:
        repository.lastOpenedAt &&
        Number.isFinite(repository.lastOpenedAt) &&
        repository.lastOpenedAt > 0
          ? new Date(repository.lastOpenedAt).toISOString()
          : null,
    })),
    matchingRepositories,
    repoQuery,
    repoPage,
    repoPages: Math.max(1, Math.ceil(matchingRepositories / ADMIN_PAGE_SIZE)),
    users: users.map((user) => ({
      ...user,
      emailVerified: Boolean(user.emailVerified),
      githubLinked: Boolean(user.githubLinked),
      createdAt: new Date(user.createdAt).toISOString(),
      updatedAt: new Date(user.updatedAt).toISOString(),
    })),
  }
}

export async function revokeUserSessions(
  database: Database,
  userId: string,
  credentials: readonly DatabaseStatement[] = [],
) {
  await executeAtomic(database, [
    ...credentials,
    { sql: 'DELETE FROM session WHERE user_id = ?', args: [userId] },
  ])
}

export async function revokeAllSessions(
  database: Database,
  credentials: readonly DatabaseStatement[] = [],
) {
  await executeAtomic(database, [
    ...credentials,
    { sql: 'DELETE FROM session' },
  ])
}

export async function resetGlobalCache(
  database: Database,
  target: 'all' | 'content' | 'configuration' = 'all',
) {
  await executeAtomic(database, [
    ...(target === 'all' || target === 'content'
      ? [
          { sql: 'DELETE FROM cache_file' },
          { sql: 'DELETE FROM cache_file_meta' },
        ]
      : []),
    ...(target === 'all' || target === 'configuration'
      ? [{ sql: 'DELETE FROM config' }]
      : []),
  ])
  if (target !== 'configuration') clearRepositoryReads()
}
