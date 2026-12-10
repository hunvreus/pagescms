import { createClient } from '@libsql/client'
import { expect, test } from './test'

test('an expired GitHub token offers reconnection and lets the user sign out', async ({
  page,
}) => {
  const dashboard = await page.request.get('/api/dashboard')
  expect(dashboard.status()).toBe(200)

  const database = createClient({ url: process.env.E2E_DATABASE_URL! })
  try {
    await database.execute(
      "UPDATE account SET access_token_expires_at = 0 WHERE id = 'playwright-github'",
    )
  } finally {
    database.close()
  }

  const session = await page.request.get('/api/session')
  expect((await session.json()).user.id).toBe('playwright-user')
  const expired = await page.request.get('/api/dashboard')
  expect(expired.status()).toBe(403)
  expect(await expired.json()).toEqual({ code: 'github_reconnect_required' })

  await page.goto('/')
  const reconnect = page.getByRole('button', { name: 'Reconnect GitHub' })
  await expect(reconnect).toBeVisible()
  await page.route('**/api/auth/link-social', (route) => {
    expect(route.request().postDataJSON()).toMatchObject({
      provider: 'github',
      callbackURL: '/',
    })
    return route.fulfill({ json: { url: '/reconnected', redirect: false } })
  })
  await page.route('**/reconnected', (route) =>
    route.fulfill({ body: 'GitHub reauthorization' }),
  )
  await reconnect.click()
  await expect(page).toHaveURL(/\/reconnected$/)

  await page.goto('/')
  await page.getByRole('button', { name: 'Sign out' }).click()
  await expect(page).toHaveURL(/\/sign-in$/)
  const signedOut = await page.request.get('/api/session')
  expect((await signedOut.json()).user).toBeNull()
})
