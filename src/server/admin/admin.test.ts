import { expect, it, vi } from 'vitest'
import type { InStatement } from '@libsql/client'
import {
  readReferenceFileCached,
  readRepositoryCached,
  registerRepositoryReader,
} from '#/server/cache/repository-read'
import {
  loadAdminDashboard,
  resetGlobalCache,
  revokeUserSessions,
} from './admin'

it(
  'reads administration data and applies changes on D1',
  { timeout: 20_000 },
  async () => {
    const { Miniflare } = await import('miniflare')
    const { createD1Database } = await import('#/server/db/client')
    const worker = new Miniflare({
      modules: true,
      script: 'export default {fetch(){return new Response("ok")}}',
      compatibilityDate: '2026-07-30',
      d1Databases: { DATABASE: 'admin' },
    })
    try {
      const binding = await worker.getD1Database('DATABASE')
      await binding.batch([
        binding.prepare(
          'CREATE TABLE user (id text, name text, email text, email_verified integer, github_username text, created_at integer, updated_at integer)',
        ),
        binding.prepare(
          'CREATE TABLE account (user_id text, provider_id text)',
        ),
        binding.prepare('CREATE INDEX idx_account_userId ON account(user_id)'),
        binding.prepare(
          'CREATE INDEX idx_account_providerId ON account(provider_id)',
        ),
        binding.prepare('CREATE TABLE session (user_id text)'),
        binding.prepare(
          'CREATE TABLE repository (id integer primary key, source text, owner text, repo text, external_id text, owner_id text, last_opened_at integer)',
        ),
        binding.prepare(
          'CREATE TABLE collaborator (repo_id integer, owner_id integer)',
        ),
        binding.prepare('CREATE TABLE config (id integer)'),
        binding.prepare('CREATE TABLE cache_file (id integer)'),
        binding.prepare(
          'CREATE TABLE cache_file_meta (owner text, repo text, branch text, source text)',
        ),
        binding.prepare(
          "INSERT INTO user VALUES ('u', 'User', 'u@example.test', 1, 'editor', 1000, 2000)",
        ),
        binding.prepare("INSERT INTO account VALUES ('u', 'github')"),
        binding.prepare("INSERT INTO session VALUES ('u')"),
        binding.prepare(
          "INSERT INTO repository VALUES (NULL,'github.com', 'owner', 'repo', '10', '20', 3000)",
        ),
        binding.prepare(
          "INSERT INTO repository VALUES (NULL,'github.com', 'owner', 'unknown', '11', '20', 0)",
        ),
        binding.prepare('INSERT INTO collaborator VALUES (10, 20)'),
        binding.prepare('INSERT INTO cache_file VALUES (1)'),
      ])
      const database = createD1Database(binding)
      const data = await loadAdminDashboard(database, database, {
        query: 'editor',
        page: 1,
        repoQuery: 'OWNER/REPO',
      })
      expect(data).toMatchObject({
        metrics: { users: 1, hasContent: true },
        matchingUsers: 1,
        matchingRepositories: 1,
        users: [{ emailVerified: true, githubLinked: true }],
        repositories: [{ collaborators: 1 }],
      })
      for (const query of ['_', '%', "O'Brien"]) {
        const dashboard = await loadAdminDashboard(database, database, {
          query,
          repoQuery: query,
          page: 1,
        })
        expect(dashboard.matchingUsers).toBe(0)
        expect(dashboard.matchingRepositories).toBe(0)
      }
      await binding.batch([
        binding
          .prepare("UPDATE user SET name=? WHERE id='u'")
          .bind("O'Brien_100%"),
        binding
          .prepare("UPDATE repository SET repo=? WHERE external_id='10'")
          .bind("O'Brien_100%"),
      ])
      for (const query of ['_', '%', "o'brien"]) {
        const dashboard = await loadAdminDashboard(database, database, {
          query,
          repoQuery: query,
          page: 1,
        })
        expect(dashboard.matchingUsers).toBe(1)
        expect(dashboard.matchingRepositories).toBe(1)
      }
      const unfiltered = await loadAdminDashboard(database, database, {
        query: '',
        page: 1,
      })
      expect(
        unfiltered.repositories.find(
          (repository) => repository.repo === 'unknown',
        )?.lastOpenedAt,
      ).toBeNull()
      await revokeUserSessions(database, 'u')
      const api = {}
      registerRepositoryReader(api, 'admin-cache-test')
      const read = (text: string) =>
        readRepositoryCached(
          api,
          'owner',
          'repo',
          'file',
          60000,
          async () => text,
        )
      expect(await read('original')).toBe('original')
      await resetGlobalCache(database, 'configuration')
      expect(await read('changed')).toBe('original')
      const caches = [readRepositoryCached, readReferenceFileCached]
      let finish!: (value: string) => void
      const pending = new Promise<string>((resolve) => {
        finish = resolve
      })
      const inFlight = caches.map((cache) =>
        cache(api, 'owner', 'repo', 'slow', 60000, () => pending),
      )
      await readReferenceFileCached(
        api,
        'owner',
        'repo',
        'file',
        60000,
        async () => 'original',
      )
      await resetGlobalCache(database, 'content')
      finish('old')
      expect(await Promise.all(inFlight)).toEqual(['old', 'old'])
      for (const cache of caches) {
        for (const key of ['slow', 'file']) {
          expect(
            await cache(
              api,
              'owner',
              'repo',
              key,
              60000,
              async () => 'changed',
            ),
          ).toBe('changed')
        }
      }
      expect(
        (await binding.prepare('SELECT * FROM session').all()).results,
      ).toEqual([])
      expect(
        (await binding.prepare('SELECT * FROM cache_file').all()).results,
      ).toEqual([])
    } finally {
      await worker.dispose()
    }
  },
)

it('uses ordered pages and indexed lookups even with tied timestamps', async () => {
  const { createClient } = await import('@libsql/client')
  const { migrate } = await import('drizzle-orm/libsql/migrator')
  const { createLibSqlDatabase } = await import('#/server/db/client')
  const client = createClient({ url: 'file::memory:' })
  const db = createLibSqlDatabase(client)
  try {
    await migrate(db, { migrationsFolder: './drizzle' })
    await client.batch(
      [
        `WITH RECURSIVE ids(n) AS (SELECT 1 UNION ALL SELECT n+1 FROM ids WHERE n<21)
       INSERT INTO user(id, name, email, created_at)
       SELECT printf('u%02d', n), 'Member', n || '@example.test', 1000 FROM ids`,
        `INSERT INTO account(id, account_id, user_id, provider_id)
       VALUES ('a','1','u11','github'), ('b','2','u10','other')`,
        `INSERT INTO repository(source,owner,repo,last_opened_at)
       SELECT 'github.com','owner',id,1000 FROM user ORDER BY id`,
      ],
      'write',
    )
    const execute = vi.spyOn(client, 'execute')
    const page = await loadAdminDashboard(db, db, {
      query: '',
      page: 2,
      repoPage: 2,
    })
    const statements = execute.mock.calls.map(
      ([statement]): InStatement => statement,
    )
    execute.mockRestore()
    expect(page.metrics.users).toBe(21)
    expect(page.matchingUsers).toBe(21)
    expect(page.users).toHaveLength(10)
    expect(page.users[0]).toMatchObject({ id: 'u11', githubLinked: true })
    expect(page.users[1]).toMatchObject({ id: 'u10', githubLinked: false })
    expect(page.repositories[0].repo).toBe('u11')
    const plans: string[] = []
    for (const statement of statements) {
      if (typeof statement === 'string') continue
      const result = await client.execute({
        ...statement,
        sql: 'EXPLAIN QUERY PLAN ' + statement.sql,
      })
      for (const row of result.rows) plans.push(String(row.detail))
    }
    expect(plans).toEqual(
      expect.arrayContaining([
        expect.stringContaining('idx_user_createdAt_id'),
        expect.stringContaining('idx_account_userId'),
        expect.stringContaining('idx_repository_lastOpenedAt'),
        expect.stringContaining('uq_collaborator_owner_repo_email_ci'),
      ]),
    )
    expect(
      plans.filter((detail) => detail.includes('MATERIALIZE page')),
    ).toHaveLength(2)
    const filtered = await loadAdminDashboard(db, db, {
      query: 'member',
      page: 3,
      repoQuery: 'owner/u',
      repoPage: 3,
    })
    expect(filtered.users.map(({ id }) => id)).toEqual(['u01'])
    expect(filtered.repositories.map(({ repo }) => repo)).toEqual(['u01'])
  } finally {
    client.close()
  }
})
