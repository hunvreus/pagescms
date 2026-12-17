import type { Page } from '@playwright/test'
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

// Exercise the standalone listing fallback, even with a single installation.
async function omitInitialList(page: Page) {
  await page.route('**/api/dashboard?projects=1', async (route) => {
    const url = new URL(route.request().url())
    url.search = ''
    await route.continue({ url: url.href })
  })
}

test('a single installation loads its first list with the dashboard', async ({
  page,
}) => {
  const listings: string[] = []
  page.on('request', (request) => {
    if (new URL(request.url()).pathname === '/api/repositories')
      listings.push(request.url())
  })
  await page.goto('/')
  await expect(
    page.getByRole('link', { name: 'fixture', exact: true }),
  ).toBeVisible()
  expect(listings).toHaveLength(0)
})

for (const [endpoint, message, width] of [
  ['dashboard', 'Could not load projects.', 390],
  ['repositories', 'Could not load repositories.', 1200],
] as const) {
  test(`a stalled ${endpoint} request times out and can be retried`, async ({
    page,
  }) => {
    if (endpoint === 'repositories') await omitInitialList(page)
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
    await omitInitialList(page)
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
