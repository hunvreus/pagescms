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

for (const { name, lostResponse, sessionEmail } of [
  {
    name: 'continues when the verification response is lost after sign-in',
    lostResponse: true,
    sessionEmail: 'editor@example.com',
  },
  {
    name: 'continues when a used code belongs to the signed-in account',
    lostResponse: false,
    sessionEmail: 'editor@example.com',
  },
  {
    name: 'keeps verification open when the session belongs to another account',
    lostResponse: false,
    sessionEmail: 'other@example.com',
  },
  {
    name: 'lets the user request a fresh code when no session was established',
    lostResponse: true,
    sessionEmail: null,
  },
]) {
  test(name, async ({ page }) => {
    const email = 'editor@example.com'
    let submissions = 0
    let recoveryChecks = 0
    await page.route('**/api/session', (route) => {
      if (submissions) recoveryChecks++
      return route.fulfill({
        json: {
          user: submissions && sessionEmail ? { email: sessionEmail } : null,
          methods: { email: true, github: false, google: false },
        },
      })
    })
    await page.route('**/api/auth/email-otp/send-verification-otp', (route) =>
      route.fulfill({ json: { success: true } }),
    )
    await page.route('**/api/auth/sign-in/email-otp', (route) => {
      submissions++
      return lostResponse
        ? route.abort()
        : route.fulfill({ status: 400, json: { code: 'INVALID_OTP' } })
    })
    await page.route('**/after-sign-in', (route) =>
      route.fulfill({ body: 'OK' }),
    )

    await page.goto('/sign-in?redirect=%2Fafter-sign-in')
    await page.getByRole('textbox', { name: 'Email' }).fill(email)
    await page.getByRole('button', { name: 'Continue with email' }).click()
    await page.getByRole('textbox', { name: 'Six-digit code' }).fill('123456')
    await page.getByRole('button', { name: 'Verify code' }).click()

    if (sessionEmail === email) {
      await expect(page).toHaveURL(/\/after-sign-in$/)
    } else {
      if (lostResponse)
        await expect(
          page.getByRole('textbox', { name: 'Six-digit code' }),
        ).toHaveValue('')
      else await expect(page.getByText('That code is incorrect.')).toBeVisible()
      await expect(
        page.getByRole('button', { name: 'Resend code' }),
      ).toBeEnabled()
    }
    expect(submissions).toBe(1)
    expect(recoveryChecks).toBe(1)
  })
}
