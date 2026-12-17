import { createHmac } from 'node:crypto'
import { readFile } from 'node:fs/promises'
import { createClient } from '@libsql/client'
import { expect, it } from 'vitest'
import { createPagesCmsAuth } from '#/server/auth/index'
import { createLibSqlDatabase } from '#/server/db/client'
import { sessionTable, userTable } from '#/server/db/schema'
import { readAvatar } from '#/server/account/avatar'
import type { RequestServices } from '#/server/context'

it('preserves legacy pictures without their bytes in the Better Auth cookie cache', async () => {
  const client = createClient({ url: 'file::memory:' })
  const database = createLibSqlDatabase(client)
  const apply = async (file: string) => {
    const sql = await readFile('drizzle/' + file + '.sql', 'utf8')
    await client.batch(
      sql
        .split('--> statement-breakpoint')
        .map((s) => s.trim())
        .filter(Boolean),
      'write',
    )
  }
  try {
    await apply('0000_wet_overlord')
    await apply('0001_slimy_grandmaster')
    const bytes = Buffer.alloc(119 * 1024)
    bytes.set([137, 80, 78, 71, 13, 10, 26, 10])
    const original = 'data:image/png;base64,' + bytes.toString('base64')
    const external = 'https://avatars.githubusercontent.com/u/1'
    await database.insert(userTable).values([
      {
        id: 'legacy',
        email: 'legacy@example.test',
        name: 'Legacy',
        image: original,
      },
      {
        id: 'oauth',
        email: 'oauth@example.test',
        name: 'OAuth',
        image: external,
      },
    ])
    const token = 'avatar-session-token'
    const secret = 'avatar-migration-test-secret-with-32-characters'
    await database.insert(sessionTable).values({
      id: 's',
      userId: 'legacy',
      token,
      expiresAt: new Date(Date.now() + 60000),
    })
    const signature = createHmac('sha256', secret)
      .update(token)
      .digest('base64')
    const cookie =
      'better-auth.session_token=' + encodeURIComponent(token + '.' + signature)
    const auth = createPagesCmsAuth({
      database,
      configuration: { baseUrl: 'http://localhost:3000', secret },
    })
    const refresh = async () => {
      const { response, headers } = await auth.api.getSession({
        headers: new Headers({ cookie }),
        returnHeaders: true,
      })
      return {
        image: response?.user.image,
        size: headers.getSetCookie().join('\r\n').length,
      }
    }
    const before = await refresh()
    expect(before.size).toBeGreaterThan(128 * 1024)
    await apply('0002_user_avatars')
    const after = await refresh()
    expect(after.size).toBeGreaterThan(0)
    expect(after.size).toBeLessThan(4096)
    expect(after.image).toMatch(/^\/api\/avatars\/[a-f0-9]{32}$/)
    const picture = await readAvatar(
      { database } as RequestServices,
      'legacy',
      after.image!.split('/').pop()!,
    )
    expect(picture?.type).toBe('image/png')
    expect(Buffer.compare(picture!.bytes, bytes)).toBe(0)
    expect(
      (await client.execute("SELECT image FROM user WHERE id='oauth'")).rows[0]
        .image,
    ).toBe(external)
  } finally {
    client.close()
  }
})
