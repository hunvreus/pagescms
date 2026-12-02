import type { Page } from '@playwright/test'
import type { MediaDirectoryData } from '#/features/media/media-model'
import { eq } from 'drizzle-orm'
import { createClient } from '@libsql/client'
import { createLibSqlDatabase } from '#/server/db/client'
import { encryptSecret } from '#/server/auth/secret-crypto'
import { collaboratorCryptoKey } from './auth-fixture'
import {
  actionRunTable,
  githubInstallationTokenTable,
} from '#/server/db/schema'
import { expect, test } from './test'

async function runs() {
  const url = process.env.E2E_DATABASE_URL
  if (!url) throw new Error('Isolated browser database is required')
  const client = createClient({ url, timeout: 1000 })
  try {
    return await createLibSqlDatabase(client)
      .select()
      .from(actionRunTable)
      .where(eq(actionRunTable.repo, 'fixture'))
  } finally {
    client.close()
  }
}

test('an invited editor without GitHub access can publish a configured sidebar action', async ({
  page,
  isolation,
}) => {
  const client = createClient({
    url: process.env.E2E_DATABASE_URL!,
    timeout: 1000,
  })
  try {
    await client.executeMultiple(`
      DELETE FROM account WHERE user_id = 'playwright-user';
      UPDATE user SET github_username = NULL WHERE id = 'playwright-user';
      INSERT INTO collaborator (type, installation_id, owner_id, repo_id, owner, repo, email, user_id)
      VALUES ('org', 30, 1, 1, 'pagescms', 'fixture', 'editor@example.com', 'playwright-user');
    `)
    await createLibSqlDatabase(client)
      .insert(githubInstallationTokenTable)
      .values({
        installationId: 30,
        ...(await encryptSecret(
          'fixture-installation-token',
          collaboratorCryptoKey,
        )),
        expiresAt: new Date(Date.now() + 3_600_000),
      })
  } finally {
    client.close()
  }
  await page.setExtraHTTPHeaders({
    'x-pagescms-e2e-scope': isolation.scope,
    'x-pagescms-e2e-collaborator': 'true',
  })
  await page.goto('/github/pagescms/fixture/main')
  await page.getByRole('button', { name: 'Publish', exact: true }).click()
  await page
    .getByRole('alertdialog')
    .getByRole('button', { name: 'Publish', exact: true })
    .click()
  await expect
    .poll(async () => (await runs()).map((run) => run.actionName))
    .toEqual(['publish'])
  expect((await runs())[0]).toMatchObject({
    workflow: 'deploy.yml',
    triggeredBy: { userId: 'playwright-user', githubUsername: null },
  })
  const publish = page.getByRole('button', { name: 'Publish', exact: true })
  const more = page.getByRole('button', {
    name: 'Recent runs for Publish',
    exact: true,
  })
  await expect(publish).toBeFocused()
  await expect(more).toHaveCSS('opacity', '0')
  await publish.hover()
  await expect(more).toHaveCSS('opacity', '1')
  await page.getByRole('heading', { name: 'Overview', exact: true }).hover()
  await expect(more).toHaveCSS('opacity', '0')
  await page.keyboard.press('Tab')
  await expect(more).toBeFocused()
  await expect(more).toHaveCSS('opacity', '1')
  await page.keyboard.press('Enter')
  const history = page.getByRole('menu', {
    name: 'Recent runs for Publish',
    exact: true,
  })
  await expect(history.getByRole('listitem')).toHaveCount(1)
  await expect(
    history.getByRole('menuitem', { name: 'View run history' }),
  ).toHaveCount(0)
})

test('run controls show only actions the repository marks runnable', async ({
  page,
}) => {
  await page.route('**/api/repository?**', async (route) => {
    const response = await route.fetch()
    await route.fulfill({
      response,
      json: {
        ...(await response.json()),
        runnableRepositoryActions: ['input-test'],
      },
    })
  })
  await page.goto('/github/pagescms/fixture/main/file/groups')
  await expect(
    page.getByRole('button', { name: 'Test action inputs', exact: true }),
  ).toBeVisible()
  for (const name of ['Publish', 'Confirm workflow']) {
    await expect(page.getByRole('button', { name, exact: true })).toHaveCount(0)
  }
  await page.getByRole('link', { name: 'Actions', exact: true }).click()
  await expect(
    page.getByRole('button', { name: 'Run', exact: true }),
  ).toBeDisabled()
})

test('content-page confirmation uses an alert dialog and restores focus', async ({
  page,
}) => {
  const nativeDialogs: string[] = []
  page.on('dialog', async (dialog) => {
    nativeDialogs.push(dialog.type())
    await dialog.dismiss()
  })
  await page.goto('/github/pagescms/fixture/main/file/groups')
  await page.waitForLoadState('networkidle')
  const trigger = page.getByRole('button', {
    name: 'Confirm workflow',
    exact: true,
  })
  await trigger.click()
  const dialog = page.getByRole('alertdialog', { name: 'Deploy site?' })
  await expect(dialog).toContainText(
    'This will trigger the deployment workflow.',
  )
  await expect(
    dialog.getByRole('button', { name: 'Deploy', exact: true }),
  ).toBeVisible()
  await dialog.getByRole('button', { name: 'Cancel', exact: true }).click()
  await expect(trigger).toBeFocused()
  expect(await runs()).toHaveLength(0)
  await trigger.click()
  await dialog.getByRole('button', { name: 'Deploy', exact: true }).click()
  await expect(dialog).toHaveCount(0)
  await expect.poll(async () => (await runs()).length).toBe(1)
  expect(nativeDialogs).toEqual([])
})

test('action input dialog validates fields, retains values after failure, and submits typed inputs', async ({
  page,
}) => {
  await page.goto('/github/pagescms/fixture/main/file/groups')
  await page.waitForLoadState('networkidle')
  const trigger = page.getByRole('button', {
    name: 'Test action inputs',
    exact: true,
  })
  await trigger.click()
  const dialog = page.getByRole('dialog', { name: 'Run input test?' })
  await expect(dialog).toContainText('Check the supplied inputs.')
  const submit = dialog.getByRole('button', { name: 'Start test', exact: true })
  await expect(submit.locator('svg')).toHaveCount(0)
  await expect(dialog.locator('[data-slot=field]')).toHaveCount(5)
  await submit.click()
  expect(await runs()).toHaveLength(0)
  await dialog.getByLabel('Action title').fill('Release')
  await submit.click()
  expect(await runs()).toHaveLength(0)
  await dialog.getByLabel('Action notes').fill('Ship it')
  await dialog.getByRole('combobox', { name: 'Environment' }).click()
  await page.getByRole('option', { name: 'Production', exact: true }).click()
  await dialog.getByLabel('Force').uncheck()
  await dialog.getByLabel('Count').fill('3')
  await page.route('**/api/action-runs', (route) =>
    route.request().method() === 'POST' ? route.abort() : route.continue(),
  )
  await submit.click()
  await expect(
    page
      .locator('[data-sonner-toast]')
      .filter({ hasText: 'Could not run action.' }),
  ).toBeVisible()
  await expect(dialog.getByLabel('Action title')).toHaveValue('Release')
  await page.unroute('**/api/action-runs')
  await submit.click()
  await expect(dialog).toHaveCount(0)
  await expect.poll(async () => (await runs()).length).toBe(1)
  expect((await runs())[0].payload).toMatchObject({
    inputs: {
      title: 'Release',
      notes: 'Ship it',
      environment: 'production',
      force: false,
      count: 3,
    },
  })
  await expect(trigger).toBeFocused()
})

test('confirm false still collects fields but dispatches immediately without fields', async ({
  page,
}) => {
  await page.goto('/github/pagescms/fixture/main/file/groups')
  await page.waitForLoadState('networkidle')
  await page
    .getByRole('button', { name: 'Inputs without confirmation', exact: true })
    .click()
  const dialog = page.getByRole('dialog')
  await expect(dialog.getByLabel('Message')).toHaveValue('Hello')
  expect(await runs()).toHaveLength(0)
  const firstDispatch = page.waitForResponse(
    (response) =>
      response.url().includes('/api/action-runs') &&
      response.request().method() === 'POST',
  )
  await dialog
    .getByRole('button', { name: 'Inputs without confirmation', exact: true })
    .click()
  await expect(dialog).toHaveCount(0)
  expect((await firstDispatch).ok()).toBe(true)
  expect(await runs()).toHaveLength(1)
  expect((await runs())[0].payload).toMatchObject({
    inputs: { message: 'Hello' },
  })
  const secondDispatch = page.waitForResponse(
    (response) =>
      response.url().includes('/api/action-runs') &&
      response.request().method() === 'POST',
  )
  await page
    .getByRole('button', { name: 'Run immediately', exact: true })
    .click()
  expect((await secondDispatch).ok()).toBe(true)
  expect(await runs()).toHaveLength(2)
  await expect(page.getByRole('dialog')).toHaveCount(0)
  await expect(page.getByRole('alertdialog')).toHaveCount(0)
  expect(
    (await runs()).find((run) => run.actionName === 'immediate-test')?.payload,
  ).toMatchObject({ inputs: {} })
})

test('sidebar history loads on open and returns the latest three matching shared runs', async ({
  page,
}) => {
  const requests: string[] = []
  page.on('request', (request) => {
    if (request.url().includes('/api/actions/recent?'))
      requests.push(request.url())
  })
  await page.goto('/github/pagescms/fixture/main')
  const trigger = page.getByRole('button', {
    name: 'Recent runs for Publish',
    exact: true,
  })
  await expect(trigger).toBeAttached()
  expect(requests).toHaveLength(0)
  const publish = page
    .locator('[data-sidebar=menu-button]')
    .filter({ hasText: /^Publish$/ })
  const idle = await publish.evaluate(
    (button) => getComputedStyle(button).backgroundColor,
  )
  await publish.hover()
  const bounds = (await publish.boundingBox())!
  const hit = (await trigger.boundingBox())!
  expect(hit.y).toBe(bounds.y)
  expect(hit.height).toBe(bounds.height)
  expect(hit.x + hit.width).toBeCloseTo(bounds.x + bounds.width, 0)
  expect(hit.width).toBeGreaterThanOrEqual(32)
  const muted = await trigger.evaluate((el) => getComputedStyle(el).color)
  await trigger.hover()
  await expect(trigger).not.toHaveCSS('color', muted)
  await expect(publish).not.toHaveCSS('background-color', idle)
  let release!: () => void
  const pending = new Promise<void>((resolve) => {
    release = resolve
  })
  await page.route(
    '**/api/actions/recent?**',
    async (route) => {
      await pending
      await route.continue()
    },
    { times: 1 },
  )
  await trigger.focus()
  await trigger.press('Enter')
  let menu = page.getByRole('menu', {
    name: 'Recent runs for Publish',
    exact: true,
  })
  try {
    const loading = menu
      .getByRole('status')
      .filter({ hasText: 'Loading history' })
    await expect(loading).toBeVisible()
    await expect(loading.locator('[data-slot=spinner]')).toHaveCount(0)
  } finally {
    release()
  }
  const empty = menu.getByText('No action runs yet.', { exact: true })
  await expect(menu).toHaveAttribute('data-side', 'right')
  await expect
    .poll(
      async () =>
        (await menu.boundingBox())!.x >=
        (await publish.boundingBox())!.x + (await publish.boundingBox())!.width,
    )
    .toBe(true)
  await expect(empty).toHaveRole('status')
  await expect(empty).toHaveCSS('opacity', '1')
  await expect(empty).toHaveCSS(
    'font-size',
    await menu
      .getByRole('menuitem', { name: 'View run history' })
      .evaluate((row) => getComputedStyle(row).fontSize),
  )
  await menu.hover()
  await expect(publish).not.toHaveCSS('background-color', idle)
  await page.screenshot({ path: test.info().outputPath('sidebar-history.png') })

  await page.keyboard.press('Escape')
  await expect(menu).toBeHidden()
  await expect(trigger).toBeFocused()
  const radius = await publish.evaluate(
    (button) => getComputedStyle(button).borderTopRightRadius,
  )
  expect(parseFloat(radius)).toBeGreaterThan(0)
  await expect(trigger).toHaveCSS('border-top-right-radius', radius)
  await expect(trigger).toHaveCSS('border-bottom-right-radius', radius)
  await expect(trigger).toHaveCSS('border-top-left-radius', '0px')
  await expect(trigger).toHaveCSS('outline-style', 'solid')
  await page.screenshot({
    path: test.info().outputPath('sidebar-history-focus.png'),
  })
  const client = createClient({
    url: process.env.E2E_DATABASE_URL!,
    timeout: 1000,
  })
  try {
    const at = Date.now()
    for (const [index, [action, ref, type]] of [
      ['publish', 'main', 'repository'],
      ['publish', 'main', 'repository'],
      ['publish', 'main', 'repository'],
      ['publish', 'main', 'repository'],
      ['publish-preview', 'main', 'repository'],
      ['publish', 'preview', 'repository'],
      ['publish', 'main', 'entry'],
    ].entries()) {
      await client.execute({
        sql: `INSERT INTO action_run(repository_id,owner,repo,ref,workflow_ref,sha,action_name,context_type,workflow,status,conclusion,triggered_by,payload,created_at)
      SELECT id,'pagescms','fixture',?,'main','sha',?,?,'deploy.yml',?,?,?,'{}',? FROM repository WHERE external_id='1'`,
        args: [
          ref,
          action,
          type,
          index === 2 ? 'queued' : 'completed',
          index === 2 ? null : index === 1 ? 'failure' : 'success',
          JSON.stringify({
            userId: 'other',
            name: index === 3 ? 'Morgan Taylor' : 'Editor ' + index,
          }),
          at - (10 - index) * 60000,
        ],
      })
    }
    // A busy branch can push every Publish run outside its latest 100.
    await client.execute({
      sql: `WITH RECURSIVE newer(n) AS (
        VALUES(1) UNION ALL SELECT n + 1 FROM newer WHERE n < 100
      )
      INSERT INTO action_run(repository_id,owner,repo,ref,workflow_ref,sha,action_name,context_type,workflow,status,conclusion,triggered_by,payload,created_at)
      SELECT id,'pagescms','fixture','main','main','sha','deploy','repository','deploy.yml','completed','success',?,'{}',?
      FROM repository CROSS JOIN newer WHERE external_id='1'`,
      args: [JSON.stringify({ name: 'Newer deployment' }), at],
    })
  } finally {
    client.close()
  }
  await trigger.click({ position: { x: hit.width - 2, y: hit.height - 2 } })
  menu = page.getByRole('menu', {
    name: 'Recent runs for Publish',
    exact: true,
  })
  const rows = menu.getByRole('listitem')
  await expect(rows).toHaveCount(3)
  await expect(rows.first()).toHaveCSS(
    'column-gap',
    await menu
      .getByRole('menuitem', { name: 'View run history' })
      .evaluate((el) => getComputedStyle(el).columnGap),
  )
  for (const [i, actor] of ['Morgan Taylor', 'Editor 2', 'Editor 1'].entries())
    await expect(rows.nth(i)).toContainText(actor)
  for (const [i, status] of [
    'Success',
    'Run status unavailable',
    'Failure',
  ].entries()) {
    const row = rows.nth(i)
    await expect(row.getByRole('img', { name: status })).toHaveAttribute(
      'title',
      status,
    )
    await expect(row).not.toContainText(status)
    const attribution = row.locator('time').locator('..')
    const attributionStyle = await attribution.evaluate((el) => ({
      color: getComputedStyle(el).color,
      fontSize: getComputedStyle(el).fontSize,
    }))
    await expect(row.locator('time')).toHaveCSS(
      'font-size',
      attributionStyle.fontSize,
    )
    await expect(row.locator('time')).not.toHaveCSS(
      'color',
      attributionStyle.color,
    )
    await expect(row.locator('[data-slot=badge]')).toHaveCount(0)
    await expect(row.locator('time')).toHaveText(/^[0-9]+m ago$/)
    await expect(row).toContainText('ago by ')
    expect(
      await attribution.evaluate((el) => el.scrollWidth <= el.clientWidth),
    ).toBe(true)
    await expect(row).toHaveCSS('flex-wrap', 'nowrap')
  }
  await page.screenshot({
    path: test.info().outputPath('sidebar-recent-runs.png'),
  })
  expect(requests).toHaveLength(2)
  await menu.getByRole('menuitem', { name: 'View run history' }).click()
  await expect(page).toHaveURL(/actions\?action=publish$/)
  const table = page.getByRole('table', { name: 'Recent action runs' })
  await expect(table.getByText('Morgan Taylor', { exact: true })).toBeVisible()
  await expect(table.getByText('Newer deployment')).toHaveCount(0)
  await page.getByRole('combobox', { name: 'Filter runs by action' }).click()
  await page.getByRole('option', { name: 'All actions', exact: true }).click()
  await expect(table.getByText('Newer deployment')).toHaveCount(10)
  await expect(table.getByText('Morgan Taylor')).toHaveCount(0)
})

for (const width of [390, 1280])
  test(`editor header groups Run and history in one menu row at ${width}px`, async ({
    page,
  }) => {
    await page.setViewportSize({ width, height: 844 })
    await page.goto('/github/pagescms/fixture/main/file/groups')
    await page
      .getByRole('button', { name: 'Entry actions', exact: true })
      .click()
    const history = page.getByRole('menuitem', {
      name: 'Recent runs for Confirm workflow',
      exact: true,
    })
    const run = page.getByRole('menuitem', {
      name: 'Confirm workflow',
      exact: true,
    })
    const parent = page.getByRole('menu').filter({ has: run })
    await expect(history).toHaveJSProperty(
      'offsetTop',
      await run.evaluate((el) => (el as HTMLElement).offsetTop),
    )
    await run.focus()
    await expect(history.locator('svg')).toHaveCSS('opacity', '1')
    await run.press('ArrowRight')
    const submenu = page.getByRole('menu', {
      name: 'Recent runs for Confirm workflow',
      exact: true,
    })
    await expect(submenu).toBeInViewport({ ratio: 1 })
    await expect(submenu.getByText('No action runs yet.')).toBeVisible()
    await expect(parent).toBeVisible()
    await expect
      .poll(async () => {
        const panel = await submenu.boundingBox()
        const menu = await parent.boundingBox()
        const primary = await run.boundingBox()
        if (!panel || !menu || !primary) return false
        return width >= 768
          ? panel.x + panel.width <= menu.x + 1 ||
              panel.x >= menu.x + menu.width - 1
          : panel.y >= primary.y + primary.height - 1
      })
      .toBe(true)

    await expect(parent.getByText('No action runs yet.')).toHaveCount(0)
    await expect
      .poll(() =>
        submenu.evaluate((el) => {
          const rect = el.getBoundingClientRect()
          return el.contains(
            document.elementFromPoint(
              rect.x + rect.width / 2,
              rect.y + rect.height / 2,
            ),
          )
        }),
      )
      .toBe(true)
    await page.screenshot({
      path: test.info().outputPath(`action-menu-${width}.png`),
      animations: 'disabled',
    })
    await page.keyboard.press('ArrowLeft')
    await expect(submenu).toBeHidden()
    await expect(history).toBeFocused()
    expect(await runs()).toHaveLength(0)
  })

test('header history reveals on row hover and stays active across the flyout', async ({
  page,
}) => {
  await page.setViewportSize({ width: 1280, height: 844 })
  await page.goto('/github/pagescms/fixture/main/file/groups')
  await page.getByRole('button', { name: 'Entry actions', exact: true }).click()
  const history = page.getByRole('menuitem', {
    name: 'Recent runs for Confirm workflow',
    exact: true,
  })
  const run = page.getByRole('menuitem', {
    name: 'Confirm workflow',
    exact: true,
  })
  const ordinary = page.getByRole('menuitem', { name: 'View on GitHub' })
  const row = run.locator('..')
  await ordinary.hover()
  await expect(history.locator('svg')).toHaveCSS('opacity', '0')
  await expect(row).toHaveJSProperty(
    'offsetHeight',
    await ordinary.evaluate((el) => (el as HTMLElement).offsetHeight),
  )
  const idle = await row.evaluate((el) => getComputedStyle(el).backgroundColor)
  await run.hover()
  await expect(history.locator('svg')).toHaveCSS('opacity', '1')
  await expect(history).toHaveAttribute('aria-expanded', 'false')
  await history.hover()
  const menu = page.getByRole('menu', {
    name: 'Recent runs for Confirm workflow',
    exact: true,
  })
  await expect(menu.getByText('No action runs yet.')).toBeVisible()
  const target = (await menu.boundingBox())!
  await page.mouse.move(
    target.x + target.width / 2,
    target.y + target.height / 2,
    { steps: 16 },
  )
  await expect(menu).toBeVisible()
  await expect(row).not.toHaveCSS('background-color', idle)
  await expect(history.locator('svg')).toHaveCSS('opacity', '1')
  await ordinary.hover()
  await expect(menu).toBeHidden()
  await expect(history.locator('svg')).toHaveCSS('opacity', '0')
  await history.hover()
  await expect(menu).toBeVisible()
  await run.click()
  await expect(
    page.getByRole('alertdialog', { name: 'Deploy site?' }),
  ).toBeVisible()
  expect(await runs()).toHaveLength(0)
})

test.describe('touch action menus', () => {
  test.use({ hasTouch: true, viewport: { width: 390, height: 844 } })
  test('shows the chevron before tapping and opens only history', async ({
    page,
  }) => {
    await page.goto('/github/pagescms/fixture/main/file/groups')
    await page.getByRole('button', { name: 'Entry actions', exact: true }).tap()
    const history = page.getByRole('menuitem', {
      name: 'Recent runs for Confirm workflow',
      exact: true,
    })
    await expect(history.locator('svg')).toHaveCSS('opacity', '1')
    await history.tap()
    await expect(
      page
        .getByRole('menu', {
          name: 'Recent runs for Confirm workflow',
          exact: true,
        })
        .getByText('No action runs yet.'),
    ).toBeVisible()
    expect(await runs()).toHaveLength(0)
  })
})

async function configurePlacementActions(page: Page) {
  const coords = { owner: 'pagescms', repo: 'fixture', branch: 'main' }
  const config = await page.request.get('/api/configuration', {
    params: coords,
  })
  const { source, sha } = await config.json()
  const updated = source
    .replace(
      'media: public/images',
      'media:\n  - name: default\n    input: public/images\n    output: /images\n    actions:\n      - { name: media-test, label: Test media, workflow: media.yml }',
    )
    .replace(
      '      - name: entry-test',
      '      - { name: list-test, label: Test list, scope: collection, workflow: list.yml }\n      - name: entry-test',
    )
  const save = await page.request.post('/api/configuration', {
    headers: {
      origin: 'http://127.0.0.1:3100',
      'x-pagescms-account': 'playwright-user',
    },
    data: { ...coords, source: updated, sha },
  })
  expect(save.ok()).toBe(true)
}

test('collection and media actions precede search on desktop', async ({
  page,
}) => {
  await configurePlacementActions(page)
  await page.setViewportSize({ width: 1600, height: 900 })
  for (const [path, label] of [
    ['collection/posts', 'Test list'],
    ['media/default', 'Test media'],
  ]) {
    await page.goto('/github/pagescms/fixture/main/' + path)
    const header = page.locator('[data-slot=repository-page-header]')
    const action = header.getByRole('button', { name: label, exact: true })
    const search = header.getByRole('textbox')
    await expect(action).toBeVisible()
    await expect(search).toBeVisible()
    const group = header.getByRole('group', { name: label, exact: true })
    const history = group.getByRole('button', {
      name: 'Recent runs for ' + label,
    })
    await expect(history).toBeVisible()
    // Sample all three controls together so a font swap cannot split the measurements.
    const edges = await page.evaluate(
      ({ run, history, search }) => ({
        runRight: run.getBoundingClientRect().right,
        historyLeft: history.getBoundingClientRect().left,
        historyRight: history.getBoundingClientRect().right,
        searchLeft: search.getBoundingClientRect().left,
      }),
      {
        run: await action.elementHandle(),
        history: await history.elementHandle(),
        search: await search.elementHandle(),
      },
    )
    expect(edges.historyLeft).toBeCloseTo(edges.runRight, 0)
    expect(edges.historyRight).toBeLessThan(edges.searchLeft)
    await history.click()
    await expect(page.getByText('No action runs yet.')).toBeVisible()
    await page.screenshot({
      path: test.info().outputPath(path.split('/')[0] + '-actions.png'),
      animations: 'disabled',
    })
  }
})

test('repository and action dropdowns leave a full media grid interactive', async ({
  page,
}) => {
  await configurePlacementActions(page)
  await page.route('**/api/media?**', async (route) => {
    const response = await route.fetch()
    const body: MediaDirectoryData = await response.json()
    const file = body.entries.find((entry) => entry.type === 'file')!
    const entries = Array.from({ length: 150 }, (_, i) => ({
      ...file,
      id: String(i),
      contentType: 'text/plain',
      delivery: undefined,
      name: `media-${i}.txt`,
      path: `public/images/media-${i}.txt`,
    }))
    await route.fulfill({ response, json: { ...body, entries } })
  })
  await page.goto('/github/pagescms/fixture/main/media/default')
  await expect(page.locator('[data-media-path]')).toHaveCount(100)
  const triggers = [
    page.getByRole('button', { name: /fixture main$/ }),
    page.getByRole('button', { name: 'Recent runs for Publish', exact: true }),
    page.getByRole('button', { name: 'Recent runs for Test media' }),
  ]
  for (const trigger of triggers) {
    await trigger.click()
    const menu = page.getByRole('menu')
    await expect(menu).toBeVisible()
    await expect(page.locator('body')).not.toHaveAttribute('data-scroll-locked')
    await expect(page.getByRole('radio', { name: 'Grid view' })).toBeVisible()
    await page.keyboard.press('Escape')
    await expect(menu).toBeHidden()
    await expect(trigger).toBeFocused()
  }
  await page.setViewportSize({ width: 390, height: 844 })
  await page.getByRole('button', { name: 'Run action', exact: true }).click()
  await expect(
    page.getByRole('menuitem', { name: 'Test media', exact: true }),
  ).toBeVisible()
  await expect(page.locator('body')).not.toHaveAttribute('data-scroll-locked')
})
