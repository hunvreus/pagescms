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
      else {
        await expect(page.getByText('That code is incorrect.')).toBeVisible()
        await expect(
          page.getByRole('textbox', { name: 'Six-digit code' }),
        ).toHaveAttribute('aria-invalid', 'true')
        await expect(
          page.locator('[data-sonner-toast][data-type="error"]'),
        ).toHaveCount(0)
      }
      await expect(
        page.getByRole('button', { name: 'Resend code' }),
      ).toBeEnabled()
    }
    expect(submissions).toBe(1)
    expect(recoveryChecks).toBe(1)
  })
}

test('a failed session check has its own recovery screen and keeps the destination', async ({
  page,
}) => {
  let attempts = 0
  await page.route('**/api/session', async (route) => {
    attempts++
    if (attempts <= 2) await route.fulfill({ status: 502, body: 'Bad Gateway' })
    else await route.continue()
  })
  await page.goto('/sign-in?redirect=%2Fafter-sign-in')
  await expect(page.getByText('Could not check your session')).toBeVisible()
  await expect(page.getByText(/Some application files/)).toHaveCount(0)
  expect(attempts).toBe(2)
  await page.getByRole('button', { name: 'Reload page' }).click()
  await expect(
    page.getByRole('heading', { name: 'Sign in to Pages CMS' }),
  ).toBeVisible()
  await expect(page).toHaveURL(/redirect=%2Fafter-sign-in/)
})

test('an interrupted verification offers a resend without replaying the code', async ({
  page,
}) => {
  await page.setViewportSize({ width: 390, height: 844 })
  await page.route('**/api/session', (route) =>
    route.fulfill({
      json: {
        user: null,
        methods: { email: true, github: false, google: false },
      },
    }),
  )
  let sends = 0
  let finishResend!: () => void
  const resend = new Promise<void>((resolve) => {
    finishResend = resolve
  })
  await page.route(
    '**/api/auth/email-otp/send-verification-otp',
    async (route) => {
      sends++
      if (sends === 2) await resend
      return route.fulfill({ json: { success: true } })
    },
  )
  let verifies = 0
  await page.route('**/api/auth/sign-in/email-otp', (route) => {
    verifies++
    if (verifies === 1)
      return route.fulfill({ status: 502, body: 'Bad Gateway' })
    return route.fulfill({
      status: 429,
      headers: { 'X-Retry-After': '3' },
      json: { message: 'Too many requests', reason: 'quota_exceeded' },
    })
  })
  await page.goto('/sign-in')
  await page.getByRole('textbox', { name: 'Email' }).fill('editor@example.com')
  await page.getByRole('button', { name: 'Continue with email' }).click()
  const field = page.getByRole('textbox', { name: 'Six-digit code' })
  const verify = page.getByRole('button', { name: /Verify code/ })
  await field.fill('123456')
  await verify.click()
  const errors = page.locator('[data-sonner-toast][data-type="error"]')
  await expect(errors).toContainText('Sign-in was interrupted')
  await expect(field).not.toHaveAttribute('aria-invalid', 'true')
  await expect(field).toHaveValue('')
  await page.getByRole('button', { name: 'Resend code' }).click()
  await expect(field).toBeDisabled()
  finishResend()
  await expect(field).toBeEnabled()
  await expect(errors).toHaveCount(0)
  await field.fill('654321')
  await verify.click()
  await expect(errors).toContainText('Too many attempts')
  await expect(field).not.toHaveAttribute('aria-invalid', 'true')
  await expect(verify).toBeDisabled()
  await expect(verify).toBeEnabled()
  expect(sends).toBe(2)
  expect(verifies).toBe(2)
})

test('a send limit uses localized copy and expires when a suspended tab returns', async ({
  page,
}) => {
  await page.route('**/api/session', (route) =>
    route.fulfill({
      json: {
        user: null,
        locale: 'fr',
        methods: { email: true, github: false, google: false },
      },
    }),
  )
  await page.route('**/api/auth/email-otp/send-verification-otp', (route) =>
    route.fulfill({
      status: 429,
      headers: { 'Retry-After': '30' },
      json: { message: 'Too many requests' },
    }),
  )
  await page.clock.install()
  await page.goto('/sign-in')
  const email = page.getByRole('textbox', { name: 'E-mail' })
  const send = page.getByRole('button', { name: /Continuer par e-mail/ })
  await email.fill('editor@example.com')
  await send.click()
  await expect(
    page.locator('[data-sonner-toast][data-type="error"]'),
  ).toContainText('Trop de tentatives. Patientez avant de réessayer.')
  await expect(email).toHaveValue('editor@example.com')
  await expect(email).not.toHaveAttribute('aria-invalid', 'true')
  await expect(send).toBeDisabled()

  // Move wall time forward without running the suspended tab's interval.
  const now = await page.evaluate(() => Date.now())
  await page.clock.pauseAt(new Date(now + 2_000))
  await page.clock.setSystemTime(new Date(now + 31_000))
  await page.evaluate(() =>
    document.dispatchEvent(new Event('visibilitychange')),
  )
  await expect(send).toBeEnabled({ timeout: 3000 })
  await expect(send).toHaveText('Continuer par e-mail')
})

test('stalled email requests unlock the form without replaying a code', async ({
  page,
}) => {
  test.setTimeout(55000)
  let reads = 0
  await page.route('**/api/session', (route) => {
    reads++
    return route.fulfill({
      json: {
        user: null,
        methods: { email: true, github: false, google: false },
      },
    })
  })
  let sends = 0
  await page.route(
    '**/api/auth/email-otp/send-verification-otp',
    async (route) => {
      if (++sends === 1) return
      await route.fulfill({ json: { success: true } })
    },
  )
  let verifies = 0
  await page.route('**/api/auth/sign-in/email-otp', () => {
    verifies++
  })
  await page.goto('/sign-in')
  await page.getByRole('textbox', { name: 'Email' }).fill('editor@example.com')
  const send = page.getByRole('button', { name: 'Continue with email' })
  await send.click()
  await expect(send).toBeDisabled()
  await expect(send).toBeEnabled({ timeout: 20000 })
  await send.click()
  await page.getByRole('textbox', { name: 'Six-digit code' }).fill('123456')
  const before = reads
  await page.getByRole('button', { name: 'Verify code' }).click()
  await expect(
    page.locator('[data-sonner-toast][data-type="error"]'),
  ).toContainText('Sign-in was interrupted', { timeout: 22000 })
  await expect(page.getByRole('button', { name: 'Resend code' })).toBeEnabled()
  await expect(
    page.getByRole('button', { name: 'Sign in another way' }),
  ).toBeEnabled()
  expect(reads).toBeGreaterThan(before)
  expect(verifies).toBe(1)
  expect(sends).toBe(2)
})

test('GitHub sign-in returns to a branch containing a slash', async ({
  page,
}) => {
  const branch = '/github/pagescms/fixture/docs-preview%2Fpages-cms'
  await page.route('**/api/session', (route) =>
    route.fulfill({
      json: {
        user: null,
        profileCompleted: false,
        isAdmin: false,
        methods: { email: false, github: true, google: false },
      },
    }),
  )
  await page.route('**/api/auth/sign-in/social', (route) => {
    const { callbackURL } = route.request().postDataJSON()
    expect(callbackURL).toBe(`/auth/redirect?to=${encodeURIComponent(branch)}`)
    return route.fulfill({ json: { url: callbackURL, redirect: false } })
  })
  await page.goto(branch)
  const callback = page.waitForURL('**/auth/redirect?*', {
    waitUntil: 'commit',
  })
  await page.getByRole('button', { name: 'Sign in with GitHub' }).click()
  await callback
  // The simulated provider leaves us signed out, so the branch prompts again.
  await expect(page).toHaveURL(
    `/sign-in?redirect=${encodeURIComponent(branch)}`,
  )
})
