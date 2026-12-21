import { createClient } from '@libsql/client'
import { migrate } from 'drizzle-orm/libsql/migrator'
import { expect, it, vi } from 'vitest'
import { createLibSqlDatabase } from '#/server/db/client'
import { userTable } from '#/server/db/schema'
import { withGitHubCallback } from './github-callback'
import { createPagesCmsAuth } from './index'

it.for([
  'success',
  'email_not_verified',
  'email_does_not_match',
  'account_already_linked_to_different_user',
])(
  'preserves the email session when linking GitHub (%s)',
  async (result, { onTestFinished }) => {
    const client = createClient({ url: 'file::memory:' })
    onTestFinished(() => client.close())
    const database = createLibSqlDatabase(client)
    await migrate(database, { migrationsFolder: './drizzle' })
    const baseUrl = 'https://cms.test'
    const email = 'editor@example.test'
    let otp = ''
    const auth = createPagesCmsAuth({
      database,
      configuration: {
        baseUrl,
        secret: 'fixture-auth-secret-with-at-least-32-characters',
        github: { clientId: 'client', clientSecret: 'secret' },
      },
      emailProvider: {
        send: async (message) => {
          otp = message.subject.match(/\d{6}/)?.[0] ?? ''
        },
      },
    })
    const cookies = new Map<string, string>()
    async function request(path: string, body?: object) {
      const headers = {
        origin: baseUrl,
        'content-type': 'application/json',
        cookie: Array.from(cookies.values()).join('; '),
      }
      const response = await auth.handler(
        new Request(baseUrl + '/api/auth/' + path, {
          headers,
          method: body ? 'POST' : 'GET',
          body: JSON.stringify(body),
        }),
      )
      for (const cookie of response.headers.getSetCookie()) {
        const pair = cookie.split(';')[0]
        cookies.set(pair.split('=')[0], pair)
      }
      return response
    }
    await request('email-otp/send-verification-otp', { email, type: 'sign-in' })
    const login = await request('sign-in/email-otp', { email, otp })
    expect(login.status).toBe(200)
    const session = async () =>
      (await request('get-session')).json<{
        session: { id: string }
        user: { id: string; githubUsername: string | null }
      }>()
    const before = await session()
    if (result === 'account_already_linked_to_different_user') {
      await database.insert(userTable).values({
        id: 'other',
        name: 'Other',
        email: 'other@example.test',
        emailVerified: true,
      })
      const { internalAdapter } = await auth.$context
      await internalAdapter.createAccount({
        userId: 'other',
        providerId: 'github',
        accountId: '42',
      })
    }
    const start = await request('link-social', {
      provider: 'github',
      callbackURL: '/settings#security',
      errorCallbackURL: '/settings?githubConnect=true#security',
      disableRedirect: true,
    })
    const state = new URL(
      (await start.json<{ url: string }>()).url,
    ).searchParams.get('state')
    const githubEmail =
      result === 'email_does_not_match' ? 'other@example.test' : email
    const fetcher = vi
      .spyOn(globalThis, 'fetch')
      .mockResolvedValueOnce(
        Response.json({
          access_token: 'token',
          token_type: 'bearer',
          scope: '',
        }),
      )
      .mockResolvedValueOnce(
        Response.json({
          id: 42,
          login: 'octo',
          name: 'Octo',
          avatar_url: null,
          email: githubEmail,
        }),
      )
      .mockResolvedValueOnce(
        Response.json([
          {
            email: githubEmail,
            verified: result !== 'email_not_verified',
            primary: true,
          },
        ]),
      )
    onTestFinished(() => fetcher.mockRestore())
    const callback = await withGitHubCallback(() =>
      request('callback/github?code=fixture&state=' + state),
    )
    const redirect = new URL(callback.headers.get('location')!, baseUrl)
    expect(redirect.pathname).toBe('/settings')
    expect(redirect.hash).toBe('#security')
    expect(redirect.searchParams.get('error')).toBe(
      result === 'success' ? null : result,
    )
    expect(redirect.searchParams.has('githubConnect')).toBe(
      result !== 'success',
    )
    const after = await session()
    expect(after.session.id).toBe(before.session.id)
    expect(after.user.id).toBe(before.user.id)
    expect(after.user.githubUsername).toBe(result === 'success' ? 'octo' : null)
    const accounts = await database.query.accountTable.findMany()
    expect(
      accounts.filter((a) => a.providerId === 'github').map((a) => a.userId),
    ).toEqual(
      result === 'success'
        ? [before.user.id]
        : result === 'account_already_linked_to_different_user'
          ? ['other']
          : [],
    )
  },
)
