import { createClient } from '@libsql/client'
import { expect, test } from './test'

test('an expired GitHub token supports retry, reconnection feedback and sign-out', async ({
  page,
}) => {
  const dashboard = await page.request.get('/api/dashboard')
  expect(dashboard.status()).toBe(200)

  const database = createClient({
    url: process.env.E2E_DATABASE_URL!,
    timeout: 1000,
  })
  const setExpiry = (expiresAt: number | null) =>
    database.execute({
      sql: "UPDATE account SET access_token_expires_at = ? WHERE id = 'playwright-github'",
      args: [expiresAt],
    })
  try {
    await setExpiry(0)

    const session = await page.request.get('/api/session')
    expect((await session.json()).user.id).toBe('playwright-user')
    const expired = await page.request.get('/api/dashboard')
    expect(expired.status()).toBe(403)
    expect(await expired.json()).toEqual({ code: 'github_reconnect_required' })

    await page.route('**/api/dashboard', (route) =>
      route.fulfill({
        status: 503,
        json: { code: 'github_refresh_failed' },
      }),
    )
    await page.goto('/')
    const reconnect = page.getByRole('button', { name: 'Reconnect GitHub' })
    const signOut = page.getByRole('button', { name: 'Sign out' })
    const retry = page.getByRole('button', { name: 'Try again' })
    await expect(retry).toBeEnabled()
    await expect(
      page.getByText(
        'We couldn’t refresh your GitHub connection. Try again. If the problem persists, reconnect GitHub.',
      ),
    ).toBeVisible()
    // Keep the transient failure in place across development remounts.
    await page.unroute('**/api/dashboard')
    await retry.click()
    await expect(
      page.getByText('GitHub credentials have expired. Reconnect GitHub.'),
    ).toBeVisible()

    await page.route('**/api/auth/link-social', (route) => {
      expect(route.request().postDataJSON()).toMatchObject({
        provider: 'github',
        callbackURL: '/',
        errorCallbackURL: '/?githubReconnect=true',
      })
      return route.fulfill({
        json: {
          url: '/?githubReconnect=true&error=email_does_not_match',
          redirect: false,
        },
      })
    })
    await reconnect.click()
    await expect(page.getByRole('alert')).toHaveText(
      'Your GitHub email address must match your Pages CMS email address.',
    )
    await expect(reconnect).toBeEnabled()
    await expect(signOut).toBeEnabled()

    await setExpiry(Date.now() + 60_000)
    const recovered = page.waitForResponse(
      (response) =>
        new URL(response.url()).pathname === '/api/dashboard' && response.ok(),
    )
    await retry.click()
    await recovered
    await expect(reconnect).toBeHidden()

    await setExpiry(0)
    await page.goto('/')
    await signOut.click()
    await expect(page).toHaveURL(/\/sign-in$/)
    const signedOut = await page.request.get('/api/session')
    expect((await signedOut.json()).user).toBeNull()
  } finally {
    await setExpiry(null)
    database.close()
  }
})

test('Connect in Account links GitHub and explains failures without switching accounts', async ({
  page,
}) => {
  await page.route('**/api/account/settings', async (route) => {
    const response = await route.fetch()
    await route.fulfill({
      response,
      json: {
        ...(await response.json()),
        githubConnected: false,
        githubAvailable: true,
      },
    })
  })
  let error = ''
  await page.route('**/api/auth/link-social', (route) => {
    const body = route.request().postDataJSON()
    expect(body).toMatchObject({
      provider: 'github',
      callbackURL: '/settings#security',
      errorCallbackURL: '/settings?githubConnect=true#security',
    })
    const url = new URL(body.errorCallbackURL, page.url())
    url.searchParams.set('error', error)
    return route.fulfill({ json: { url: url.href, redirect: false } })
  })
  await page.goto('/settings#security')
  const connect = page.getByRole('button', { name: 'Connect', exact: true })
  const alert = page.getByRole('alert')
  const help = alert.getByRole('link', { name: 'Learn more' })
  for (const [code, message] of [
    [
      'email_does_not_match',
      'Your GitHub email address must match your Pages CMS email address.',
    ],
    [
      'account_already_linked_to_different_user',
      'This GitHub account is already connected to another Pages CMS account.',
    ],
    [
      'email_not_verified',
      'Your sign-in provider did not confirm a verified email address.',
    ],
    ['unknown', 'Could not connect GitHub. Try again.'],
  ]) {
    error = code
    await connect.click()
    await expect(alert).toContainText(message)
    await expect(help).toBeVisible()
    await expect(help).toHaveAttribute(
      'href',
      'https://pagescms.org/docs/guides/connect-github/',
    )
    await expect(help).toHaveAttribute('target', '_blank')
    await expect(page.locator('[data-sonner-toast]')).toHaveCount(0)
    await expect(connect).toBeEnabled()
    await page.setViewportSize({ width: 375, height: 667 })
  }
  expect((await (await page.request.get('/api/session')).json()).user.id).toBe(
    'playwright-user',
  )
})
