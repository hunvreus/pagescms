import { expect, test } from './test'

test.use({ storageState: { cookies: [], origins: [] } })

test('redirects guests to sign in and serves the health contract', async ({
  page,
  request,
}) => {
  await page.goto('/')
  await expect(page).toHaveURL(/\/sign-in$/)

  await expect(
    page.getByRole('heading', { name: 'Sign in to Pages CMS', exact: true }),
  ).toBeVisible()
  await expect(
    page.getByText('No sign-in provider is configured.'),
  ).toBeVisible()

  const health = await request.get('/api/health', {
    headers: { 'x-request-id': 'playwright-authentication' },
  })

  expect(health.ok()).toBe(true)
  expect(health.headers()['x-request-id']).toBe('playwright-authentication')
  expect(health.headers()['cache-control']).toBe('no-store')
  await expect(health.json()).resolves.toEqual({
    service: 'pagescms',
    status: 'ok',
    checks: { database: 'ok', cacheDatabase: 'ok' },
  })
})

test('keeps the dashboard query in the sign-in return URL', async ({
  page,
}) => {
  await page.goto('/?upgrade=month&other=keep')
  await expect(page).toHaveURL(
    /\/sign-in\?redirect=%2F%3Fupgrade%3Dmonth%26other%3Dkeep$/,
  )
})

test('redirects a guest opening a repository route instead of rendering an error', async ({
  page,
}) => {
  await page.goto('/github/pagescms/fixture/main/collection/posts')

  await expect(page).toHaveURL(
    /\/sign-in\?redirect=%2Fgithub%2Fpagescms%2Ffixture%2Fmain%2Fcollection%2Fposts$/,
  )
  await expect(
    page.getByRole('heading', { name: 'Sign in to Pages CMS', exact: true }),
  ).toBeVisible()
  await expect(page.getByText('Something went wrong')).not.toBeVisible()
})

test('shows the email code focus outline only on the active digit', async ({
  page,
}) => {
  await page.route('**/api/session', (route) =>
    route.fulfill({
      json: {
        user: null,
        profileCompleted: false,
        isAdmin: false,
        methods: { email: true, github: false, google: false },
      },
    }),
  )
  await page.route('**/api/auth/email-otp/send-verification-otp', (route) =>
    route.fulfill({ json: { success: true } }),
  )

  await page.goto('/sign-in')
  await page.getByRole('textbox', { name: 'Email' }).fill('editor@example.com')
  await page.getByRole('button', { name: 'Continue with email' }).click()

  const input = page.getByRole('textbox', { name: 'Six-digit code' })
  const digits = page.locator('[data-slot="input-otp-slot"]')
  await expect(input).toBeFocused()
  await expect(input).toHaveCSS('outline-width', '0px')
  await expect(digits.nth(0)).toHaveCSS('outline-width', '1px')

  await input.press('1')
  await expect(digits.nth(0)).toHaveCSS('outline-style', 'none')
  await expect(digits.nth(1)).toHaveCSS('outline-width', '1px')
})
