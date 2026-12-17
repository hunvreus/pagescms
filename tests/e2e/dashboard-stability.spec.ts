import { expect, test } from './test'

for (const staleMarker of [false, true]) {
  test(`dashboard finishes loading without reload loops (stale deletion marker: ${staleMarker})`, async ({
    page,
  }) => {
    if (staleMarker)
      await page.addInitScript(() => {
        if (sessionStorage.getItem('stale-marker-seeded')) return
        sessionStorage.setItem('stale-marker-seeded', 'true')
        localStorage.setItem(
          'pagescms:deleted-accounts',
          JSON.stringify(['playwright-user']),
        )
      })
    const navigations: string[] = []
    page.on('framenavigated', (frame) => {
      if (frame === page.mainFrame()) navigations.push(frame.url())
    })
    await page.goto('/')
    await expect(page.getByPlaceholder('Search by name')).toBeEnabled()
    // Observe a bounded interval: a redirect loop can temporarily render this UI.
    await page.waitForTimeout(1500)
    expect(
      navigations.filter(
        (url) => new URL(url).origin === 'http://127.0.0.1:3100',
      ).length,
    ).toBeLessThanOrEqual(2)
    expect(navigations.some((url) => url.includes('/sign-in'))).toBe(false)
    await expect(page.getByPlaceholder('Search by name')).toBeEnabled()
  })
}

test('signed-out visitors reach sign-in without requesting a dashboard', async ({
  page,
}) => {
  await page.context().clearCookies()
  const requests: string[] = []
  page.on('request', (request) => {
    const path = new URL(request.url()).pathname
    if (path === '/api/dashboard' || path === '/api/repositories')
      requests.push(path)
  })
  await page.goto('/')
  await expect(page).toHaveURL(/\/sign-in(?:\?|$)/)
  expect(requests).toEqual([])
})

for (const width of [390, 1200]) {
  test(`the dashboard stays usable while the project list loads at ${width}px`, async ({
    page,
  }) => {
    await page.setViewportSize({ width, height: 844 })
    let release!: () => void
    const held = new Promise<void>((resolve) => {
      release = resolve
    })
    let listings = 0
    await page.route(
      (url) => url.pathname === '/api/repositories',
      async (route) => {
        listings++
        await held
        await route.continue()
      },
    )
    const loading = page.getByRole('status', { name: 'Loading repositories' })
    try {
      await page.goto('/')
      await expect(loading).toBeVisible()
      await page.getByRole('button', { name: /pagescms/ }).click()
      await expect(
        page.getByRole('menuitem', { name: /pagescms/ }),
      ).toBeVisible()
      await page.keyboard.press('Escape')
    } finally {
      release()
    }
    await expect(
      page.getByRole('link', { name: 'fixture', exact: true }),
    ).toBeVisible()
    await expect(loading).toBeHidden()
    await expect(page.getByPlaceholder('Search by name')).toBeEnabled()
    expect(listings).toBe(1)
  })
}

for (const [endpoint, message, width] of [
  ['dashboard', 'Could not load projects.', 390],
  ['repositories', 'Could not load repositories.', 1200],
] as const) {
  test(`a stalled ${endpoint} request times out and can be retried`, async ({
    page,
  }) => {
    test.setTimeout(55000)
    await page.setViewportSize({ width, height: 844 })
    const requests: number[] = []
    let retry = false
    await page.route(
      (url) => url.pathname === `/api/${endpoint}`,
      async (route) => {
        requests.push(Date.now())
        if (!retry) return
        await route.continue()
      },
    )
    await page.goto('/sign-in')
    await expect(page.getByText(message, { exact: true })).toBeVisible({
      timeout: 35000,
    })
    // Strict Mode can cancel an initial fetch on remount in development.
    const attempts = requests.length
    if (process.env.PAGESCMS_E2E_PRODUCTION !== 'true' && attempts === 3)
      expect(requests[1] - requests[0]).toBeLessThan(1000)
    else expect(attempts).toBe(2)
    retry = true
    await page.getByRole('button', { name: 'Try again' }).click()
    await expect(
      page.getByRole('link', { name: 'fixture', exact: true }),
    ).toBeVisible()
    expect(requests).toHaveLength(attempts + 1)
  })
}

for (const expired of [true, false]) {
  test(`a failed repository listing offers ${expired ? 'GitHub reconnection' : 'retry only'}`, async ({
    page,
  }) => {
    let failing = true
    await page.route(
      (url) => url.pathname === '/api/repositories',
      (route) =>
        failing
          ? route.fulfill({
              status: expired ? 403 : 503,
              json: {
                code: expired
                  ? 'github_reconnect_required'
                  : 'github_refresh_failed',
              },
            })
          : route.continue(),
    )
    await page.goto('/')
    const retry = page.getByRole('button', { name: 'Try again' })
    const reconnect = page.getByRole('button', { name: 'Reconnect GitHub' })
    await expect(retry).toBeEnabled()
    if (expired) await expect(reconnect).toBeEnabled()
    else await expect(reconnect).toHaveCount(0)
    failing = false
    await retry.click()
    await expect(
      page.getByRole('link', { name: 'fixture', exact: true }),
    ).toBeVisible()
    await expect(reconnect).toHaveCount(0)
  })
}

test('returning to All projects recovers from an earlier GitHub credential error', async ({
  page,
}) => {
  const openDashboard = async () => {
    await page
      .locator(
        '[data-slot="sidebar-header"] [data-slot="dropdown-menu-trigger"]',
      )
      .click()
    await page
      .getByRole('menuitem', { name: 'All projects', exact: true })
      .click()
    await expect(page).toHaveURL(/\/$/)
  }
  await page.goto('/github/pagescms/fixture/main/collection/posts')
  await page.route('**/api/dashboard', (route) =>
    route.fulfill({ status: 403, json: { code: 'github_reconnect_required' } }),
  )
  await openDashboard()
  await expect(
    page.getByRole('button', { name: 'Reconnect GitHub' }),
  ).toBeVisible()
  await page.goBack()
  await page.unroute('**/api/dashboard')

  let release!: () => void
  const held = new Promise<void>((resolve) => {
    release = resolve
  })
  await page.route('**/api/dashboard', async (route) => {
    await held
    await route.continue()
  })
  try {
    await openDashboard()
    await expect(page.getByLabel('Loading projects').first()).toBeVisible()
  } finally {
    release()
  }
  await expect(
    page.getByRole('link', { name: 'fixture', exact: true }),
  ).toBeVisible()
})
