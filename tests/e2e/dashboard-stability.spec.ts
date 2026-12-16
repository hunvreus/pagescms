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

for (const [endpoint, message, width] of [
  ['dashboard', 'Could not load projects.', 390],
  ['repositories', 'Could not load repositories.', 1200],
] as const) {
  test(`a stalled ${endpoint} request times out and can be retried`, async ({
    page,
  }) => {
    test.setTimeout(55000)
    await page.setViewportSize({ width, height: 844 })
    let requests = 0
    await page.route(`**/api/${endpoint}**`, async (route) => {
      requests++
      if (requests <= 2) return
      await route.continue()
    })
    await page.goto('/sign-in')
    await expect(page.getByText(message, { exact: true })).toBeVisible({
      timeout: 35000,
    })
    expect(requests).toBe(2)
    await page.getByRole('button', { name: 'Try again' }).click()
    await expect(
      page.getByRole('link', { name: 'fixture', exact: true }),
    ).toBeVisible()
    expect(requests).toBe(3)
  })
}
