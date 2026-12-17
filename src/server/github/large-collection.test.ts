import { createClient } from '@libsql/client'
import { migrate } from 'drizzle-orm/libsql/migrator'
import { expect, it } from 'vitest'

import { observeRepositoryIdentity } from '#/server/access/repository-identity'
import { localizedDirectory } from '#/server/content/localized-directory'
import { createLibSqlDatabase } from '#/server/db/client'
import { createGitHubApi } from './api'
import { fillCollectionEntries } from './large-collection'

it('rebuilds a large collection at one revision, fetches only missing blobs and retries incomplete reads', async () => {
  let head = 'first'
  let missingBlob = false
  let truncated = false
  let requests = 0
  const files = Array.from({ length: 110 }, (_, i) => ({
    path: i + '.md',
    type: 'blob',
    sha: 'sha-' + i,
    size: i === 2 ? 800_000 : 10,
  }))
  const batches: string[][] = []
  const api = createGitHubApi(
    'test',
    async (url, init) => {
      requests++
      if (String(url).includes('/git/trees/')) {
        expect(String(url)).toContain('/repositories/42/git/trees/tree-' + head)
        return Response.json({ sha: 'tree-' + head, truncated, tree: files })
      }
      const { query, variables } = JSON.parse(String(init?.body))
      expect(variables.nodeId).toBe('node42')
      if (query.includes('PagesCmsDirectory')) {
        expect(query).not.toContain('entries')
        expect(variables.expression).toBe('refs/heads/main')
        return Response.json({
          data: {
            repository: {
              object: { oid: head, file: { object: { oid: 'tree-' + head } } },
            },
          },
        })
      }
      const values = Object.entries(variables).filter(([key]) =>
        key.startsWith('exp'),
      )
      const paths = values.map(([, value]) => String(value))
      batches.push(paths)
      const repository = Object.fromEntries(
        paths.map((expression, i) => {
          expect(expression).toMatch(new RegExp('^' + head + ':posts/'))
          const file = files.find((item) =>
            expression.endsWith('/' + item.path),
          )!
          return [
            'file' + i,
            missingBlob
              ? null
              : {
                  oid: file.sha,
                  byteSize: file.size,
                  text: file.sha,
                  isTruncated: false,
                },
          ]
        }),
      )
      return Response.json({ data: { repository } })
    },
    0,
    0,
    { id: 42, nodeId: 'node42' },
  )
  const client = createClient({ url: 'file::memory:' })
  try {
    const db = createLibSqlDatabase(client)
    await migrate(db, { migrationsFolder: './drizzle' })
    const identity = await observeRepositoryIdentity(db, {
      id: 42,
      owner: 'o',
      repo: 'r',
    })
    const input = {
      api,
      owner: 'o',
      repo: 'r',
      branch: 'main',
      path: 'posts',
      context: 'collection' as const,
      repositoryId: identity.id,
      enabled: true,
    }
    const schema = {
      type: 'collection' as const,
      name: 'news',
      path: 'posts',
      large: true,
    }
    const read = (forceRefresh = false) =>
      localizedDirectory(db, { ...input, forceRefresh }, schema)
    expect((await read()).entries).toHaveLength(110)
    expect(batches.map((b) => b.length)).toEqual([2, 1, 50, 50, 7])
    requests = 0
    batches.length = 0
    expect((await read()).entries).toHaveLength(110)
    expect(requests).toBe(0)

    head = 'second'
    files.pop()
    files[1].sha = 'new-sha'
    truncated = true
    await expect(read(true)).rejects.toThrow('incomplete Git tree')
    expect(batches).toHaveLength(0)
    truncated = false
    missingBlob = true
    await expect(read()).rejects.toThrow('incomplete collection snapshot')
    missingBlob = false
    const result = await read()
    expect(result.entries).toHaveLength(109)
    expect(result.entries.find((e) => e.name === '1.md')?.content).toBe(
      'new-sha',
    )
    expect(result.entries.some((e) => e.name === '109.md')).toBe(false)
    expect(batches).toEqual([['second:posts/1.md'], ['second:posts/1.md']])
  } finally {
    client.close()
  }
})

it.each([false, true])(
  'fills the next free slot and stops scheduling on failure (fail: %s)',
  async (fail) => {
    const entries = Array.from({ length: 4 }, (_, i) => ({
      type: 'file' as const,
      path: String(i),
      name: String(i),
      sha: String(i),
      size: null,
      content: null,
      downloadUrl: null,
    }))
    const started: string[] = []
    let release!: () => void
    const slow = new Promise<void>((resolve) => {
      release = resolve
    })
    const result = fillCollectionEntries(entries, [], async ([path]) => {
      started.push(path)
      if (path === '0') await slow
      if (fail && path === '1') throw new Error('rate limited')
      return [{ ...entries[Number(path)], content: path }]
    })
    expect(started).toEqual(['0', '1'])
    try {
      if (fail) await expect(result).rejects.toThrow('rate limited')
      else {
        await new Promise<void>((resolve) => setImmediate(resolve))
        expect(started).toEqual(['0', '1', '2', '3'])
      }
    } finally {
      release()
    }
    if (fail) {
      await new Promise<void>((resolve) => setImmediate(resolve))
      expect(started).toEqual(['0', '1'])
    } else {
      await result
      expect(entries.map((e) => e.content)).toEqual(['0', '1', '2', '3'])
    }
  },
)
