import { getSocialCallbackUrl } from '#/lib/auth-redirect'
import { createClient } from '@libsql/client'
import { migrate } from 'drizzle-orm/libsql/migrator'
import { expect, it, vi } from 'vitest'
import { createPagesCmsAuth } from '#/server/auth/index'
import { createLibSqlDatabase } from '#/server/db/client'

it.each(['github', 'google'])(
  'keeps %s state valid for ten minutes and rejects reuse',
  async (provider) => {
    const client = createClient({ url: 'file::memory:' })
    const database = createLibSqlDatabase(client)
    const baseUrl = 'https://cms.test'
    const handle = async (request: Request) => {
      const auth = createPagesCmsAuth({
        database,
        configuration: {
          baseUrl,
          secret: 'fixture-auth-secret-with-at-least-32-characters',
          [provider]: { clientId: 'fixture', clientSecret: 'fixture-secret' },
        },
      })
      // Better Auth skips callback URL validation in test environments.
      const context = await auth.$context
      context.skipOriginCheck = false
      return auth.handler(request)
    }

    try {
      await migrate(database, { migrationsFolder: './drizzle' })
      const started = Date.now()
      const begin = async () => {
        const signIn = await handle(
          new Request(`${baseUrl}/api/auth/sign-in/social`, {
            method: 'POST',
            headers: { 'content-type': 'application/json', origin: baseUrl },
            body: JSON.stringify({
              provider,
              callbackURL: getSocialCallbackUrl(
                '/github/owner/repo/docs-preview%2Fpages-cms',
              ),
              disableRedirect: true,
            }),
          }),
        )
        expect(signIn.status).toBe(200)
        const { url } = await signIn.json<{ url: string }>()
        const state = new URL(url).searchParams.get('state')
        const cookie = signIn.headers
          .getSetCookie()
          .find((c) => c.includes('.state='))
        if (!cookie || !state) throw new Error('Missing OAuth state or cookie')
        expect(cookie).toMatch(/Max-Age=600\b/i)
        expect(cookie).toMatch(/HttpOnly/i)
        expect(cookie).toMatch(/; Secure/i)
        expect(cookie).toMatch(/SameSite=Lax/i)
        return { state, cookie: cookie.split(';')[0] }
      }

      // A provider denial is handled only after state validation, without a token exchange.
      const callback = (value: string, browserCookie = '') =>
        handle(
          new Request(
            `${baseUrl}/api/auth/callback/${provider}?state=${value}&error=access_denied`,
            {
              headers: { cookie: browserCookie },
            },
          ),
        )
      const first = await begin()
      const second = await begin()
      vi.setSystemTime(started + 6 * 60_000)
      for (const cookie of ['', second.cookie]) {
        const mismatch = await callback(first.state, cookie)
        expect(mismatch.headers.get('location')).toContain(
          'error=state_mismatch',
        )
      }
      const valid = await callback(first.state, first.cookie)
      expect(valid.headers.get('location')).toContain('error=access_denied')
      expect(valid.headers.get('set-cookie')).toMatch(/\.state=;.*Max-Age=0/i)
      const replay = await callback(first.state, first.cookie)
      expect(replay.headers.get('location')).toContain('error=state_mismatch')
      vi.setSystemTime(started + 11 * 60_000)
      const expired = await callback(second.state, second.cookie)
      expect(expired.headers.get('location')).toContain('error=state_mismatch')
    } finally {
      vi.useRealTimers()
      client.close()
    }
  },
)
