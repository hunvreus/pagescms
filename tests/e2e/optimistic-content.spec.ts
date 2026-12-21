import type { Page, Route } from '@playwright/test'
import { expect, test } from './test'

const entry =
  '/github/pagescms/fixture/main/collection/posts/entry/content/posts/hello.md'
const collection = '/github/pagescms/fixture/main/collection/posts'
const title = (page: Page) =>
  page.getByRole('textbox', { name: 'Title', exact: true })
const save = (page: Page) =>
  page.getByRole('button', { name: 'Save', exact: true })
const resumeDraft = (page: Page) =>
  page.getByRole('list', { name: 'Local drafts' }).getByRole('link').first()
const overview = (page: Page) =>
  page.getByRole('link', { name: 'Overview', exact: true })
test.setTimeout(60_000)
async function holdWrite(page: Page, abortRetriedSave = false) {
  let held = false
  let release!: (route: Route) => void
  const request = new Promise<Route>((resolve) => {
    release = resolve
  })
  await page.route('**/*', async (route) => {
    const method = route.request().method()
    if (!['POST', 'PATCH', 'DELETE'].includes(method)) return route.continue()
    if (held && abortRetriedSave && method === 'PATCH')
      return route.abort('failed')
    held = true
    release(route)
  })
  return request
}
async function drafts(page: Page) {
  return page.evaluate(
    () =>
      new Promise<
        Array<{ value: unknown; baseSha: string | null; pendingSave?: unknown }>
      >((resolve, reject) => {
        const open = indexedDB.open('pagescms-local-files')
        open.onsuccess = () => {
          const request = open.result
            .transaction('drafts')
            .objectStore('drafts')
            .getAll()
          request.onsuccess = () => resolve(request.result)
          request.onerror = () => reject(request.error)
        }
      }),
  )
}

test('save continues off-page, preserves immediate later typing, and permits a second save with the new SHA', async ({
  page,
}) => {
  await page.goto(entry)
  await expect(title(page)).toBeVisible()
  await page.waitForLoadState('networkidle')
  await title(page).fill('Submitted title')
  const held = holdWrite(page)
  await save(page).click()
  const route = await held
  await expect(save(page)).toHaveAttribute('aria-busy', 'true')
  await expect(save(page).locator('[data-slot="spinner"]')).toBeVisible()
  await expect(
    page.getByRole('button', { name: 'Save', exact: true }),
  ).toBeDisabled()
  await expect(title(page)).toBeEditable()
  await title(page).fill('Newer title while saving')
  await overview(page).click()
  await expect(page.getByRole('list', { name: 'Local drafts' })).toContainText(
    'Newer title while saving',
  )
  await resumeDraft(page).click()
  await expect(title(page)).toHaveValue('Newer title while saving')
  await expect(
    page.getByRole('button', { name: 'Save', exact: true }),
  ).toBeDisabled()
  await overview(page).click()
  await route.continue()
  await page.unroute('**/*')
  await expect(page.getByText('File saved', { exact: true })).toBeVisible()
  const stored = await drafts(page)
  expect(stored).toHaveLength(1)
  expect(stored[0].baseSha).not.toBe('hello-sha')
  expect(stored[0].pendingSave).toBeUndefined()
  await page.reload()
  await resumeDraft(page).click()
  await expect(title(page)).toHaveValue('Newer title while saving')
  await expect(save(page)).toBeEnabled()
  await save(page).click()
  await expect(page.getByText('File saved', { exact: true })).toBeVisible()
  await page.reload()
  await expect(title(page)).toHaveValue('Newer title while saving')
  await expect(save(page)).toBeDisabled()
})

test('a failed background save retains edits and reports failure when reopened', async ({
  page,
}) => {
  await page.goto(entry)
  await expect(title(page)).toBeVisible()
  await title(page).fill('Recover failed save')
  const held = holdWrite(page, true)
  await save(page).click()
  const route = await held
  await overview(page).click()
  await route.abort('failed')
  await expect(
    page.getByText(
      'Could not complete the file operation. Your local draft is retained.',
    ),
  ).toBeVisible()
  await page.unroute('**/*')
  await resumeDraft(page).click()
  await expect(title(page)).toHaveValue('Recover failed save')
  await expect(save(page)).toBeEnabled()
  await save(page).click()
  await expect(page.getByText('File saved', { exact: true })).toBeVisible()
})

test('background create displays a pending row, then a usable confirmed entry', async ({
  page,
}) => {
  await page.goto(collection)
  await page.getByRole('link', { name: 'New entry', exact: true }).click()
  await title(page).fill('Created in background')
  const held = holdWrite(page)
  await page.getByRole('button', { name: 'Create entry', exact: true }).click()
  const route = await held
  await page.getByRole('link', { name: 'Posts', exact: true }).first().click()
  await expect(
    page.getByRole('row').filter({ hasText: 'Created in background' }),
  ).toContainText('Creating…')
  await expect(
    page.getByRole('link', { name: 'Created in background', exact: true }),
  ).toHaveCount(0)
  const pendingRow = page
    .getByRole('row')
    .filter({ hasText: 'Created in background' })
  await expect(pendingRow.getByRole('link')).toHaveCount(0)
  await expect(
    pendingRow.getByRole('button', { name: 'Edit', exact: true }),
  ).toBeDisabled()
  await route.continue()
  await page.unroute('**/*')
  await expect(page.getByText('File created', { exact: true })).toBeVisible()
  await expect(page).toHaveURL(/\/collection\/posts$/)
  await page
    .getByRole('link', { name: 'Created in background', exact: true })
    .click()
  await expect(title(page)).toHaveValue('Created in background')
  expect(await drafts(page)).toHaveLength(0)
})

const namedEntry =
  '/github/pagescms/fixture/main/collection/editable-names/entry/content/editable-names/a.json'

test('filename and field edits save in one commit and keep the new revision', async ({
  page,
}) => {
  await page.goto(namedEntry)
  const filename = page.getByRole('textbox', { name: 'Filename', exact: true })
  await expect(filename).toHaveValue('a.json')
  await expect(save(page)).toBeDisabled()
  await filename.fill('../outside.json')
  await expect(save(page)).toBeDisabled()
  await filename.fill('c.json')
  await expect(save(page)).toBeEnabled()
  await title(page).fill('Updated')
  const writes: string[] = []
  page.on('request', (request) => {
    if (request.method() === 'PATCH' && request.url().includes('/api/entries/'))
      writes.push(request.url())
  })
  await save(page).click()
  await expect(page).toHaveURL(/\/editable-names\/c\.json$/)
  expect(writes).toHaveLength(1)
  await page.reload()
  await expect(title(page)).toHaveValue('Updated')
  await expect(filename).toHaveValue('c.json')
  await expect(save(page)).toBeDisabled()
  expect(await drafts(page)).toHaveLength(0)
  await title(page).fill('Another edit')
  await save(page).click()
  await expect(page.getByText('File saved', { exact: true })).toBeVisible()
})

test('filename edits keep their destination through validation and conflict review', async ({
  page,
}) => {
  await page.goto(namedEntry)
  const filename = page.getByRole('textbox', { name: 'Filename', exact: true })
  await title(page).fill('Updated')
  await filename.fill('c.json')
  let writes = 0
  await page.route('**/api/entries/name', async (route) => {
    if (route.request().method() !== 'PATCH') return route.continue()
    writes++
    if (writes === 1)
      return route.fulfill({
        status: 400,
        json: {
          code: 'operation_error',
          message:
            'Content validation failed: ' +
            JSON.stringify([
              { path: 'title', message: 'Choose another title' },
            ]),
        },
      })
    if (writes === 2)
      return route.fulfill({ status: 409, json: { code: 'content_conflict' } })
    return route.continue()
  })
  await save(page).click()
  await expect(
    page.getByText('Choose another title', { exact: true }).first(),
  ).toBeVisible()
  await title(page).fill('Reviewed')
  await save(page).click()
  await page
    .getByRole('dialog')
    .getByRole('button', { name: 'Save changes' })
    .click()
  await expect(page).toHaveURL(/\/editable-names\/c\.json$/)
  expect(writes).toBe(3)
  await expect(title(page)).toHaveValue('Reviewed')
})

test('denied rename keeps conflict review and the draft open', async ({
  page,
}) => {
  await page.goto(namedEntry)
  await title(page).fill('Reviewed')
  await page
    .getByRole('textbox', { name: 'Filename', exact: true })
    .fill('c.json')
  let writes = 0
  await page.route('**/api/entries/name', async (route) => {
    if (++writes === 1)
      return route.fulfill({ status: 409, json: { code: 'content_conflict' } })
    const request = route.request()
    await route.fulfill({
      status: 403,
      json: {
        code: 'access_denied',
        reason: 'permission_denied',
        scope: 'repository_unverified',
        accountId: request.headers()['x-pagescms-account'],
        repository: {
          owner: 'pagescms',
          repo: 'fixture',
          repoId: request.postDataJSON().repoId,
        },
      },
    })
  })
  await save(page).click()
  const dialog = page.getByRole('dialog')
  const retry = dialog.getByRole('button', { name: 'Save changes' })
  await retry.click()
  await expect(
    dialog.getByText('Could not save your changes. Your draft is retained.'),
  ).toBeVisible()
  await expect(retry).toBeDisabled()
  await page.keyboard.press('Escape')
  await expect(title(page)).toHaveValue('Reviewed')
  await expect(save(page)).toBeDisabled()
  expect(writes).toBe(2)
})

test('an existing destination leaves both the source and local edits intact', async ({
  page,
}) => {
  await page.goto(namedEntry)
  const filename = page.getByRole('textbox', { name: 'Filename', exact: true })
  await title(page).fill('Local change')
  await filename.fill('b.json')
  const response = page.waitForResponse(
    (r) =>
      r.url().includes('/api/entries/name') && r.request().method() === 'PATCH',
  )
  await save(page).click()
  expect((await response).ok()).toBe(false)
  await expect(page).toHaveURL(/\/editable-names\/a\.json$/)
  await expect(title(page)).toHaveValue('Local change')
  await expect(filename).toHaveValue('b.json')
  await expect(save(page)).toBeEnabled()
})

test('raw entries can be renamed without editing the file', async ({
  page,
}) => {
  await page.setViewportSize({ width: 390, height: 844 })
  await page.goto(
    '/github/pagescms/fixture/main/collection/editable-source/entry/content/editable-source/a.txt',
  )
  const filename = page.getByRole('textbox', { name: 'Filename', exact: true })
  await expect(filename).toHaveValue('a.txt')
  await filename.fill('c.txt')
  await save(page).click()
  await expect(page).toHaveURL(/\/editable-source\/c\.txt$/)
  await expect(filename).toHaveValue('c.txt')
  await expect(save(page)).toBeDisabled()
})

test('renaming an entry migrates unsaved content and its draft SHA', async ({
  page,
}) => {
  await page.goto(entry)
  await expect(title(page)).toBeVisible()
  await expect(
    page.getByRole('textbox', { name: 'Filename', exact: true }),
  ).toHaveCount(0)
  await title(page).fill('Dirty rename draft')
  await page.getByRole('button', { name: 'Entry actions' }).click()
  await page.getByRole('menuitem', { name: 'Rename', exact: true }).click()
  const dialog = page.getByRole('dialog', { name: 'Rename entry' })
  await dialog.getByRole('textbox', { name: 'Filename' }).fill('renamed.md')
  await dialog.getByRole('button', { name: 'Rename', exact: true }).click()
  await expect(page).toHaveURL(/\/entry\/content\/posts\/renamed.md$/)
  await expect(title(page)).toHaveValue('Dirty rename draft')
  await save(page).click()
  await expect(page.getByText('File saved', { exact: true })).toBeVisible()
  await page.reload()
  await expect(title(page)).toHaveValue('Dirty rename draft')
  expect(await drafts(page)).toHaveLength(0)
})

test('failed delete restores the row and keeps its local draft', async ({
  page,
}) => {
  await page.goto(entry)
  await title(page).fill('Draft kept after failed delete')
  await overview(page).click()
  await page
    .getByRole('list', { name: 'Recently visited' })
    .getByRole('link')
    .first()
    .click()
  await page.getByRole('button', { name: 'Entry actions' }).click()
  await page.getByRole('menuitem', { name: 'Delete', exact: true }).click()
  const held = holdWrite(page)
  await page
    .getByRole('alertdialog')
    .getByRole('button', { name: 'Delete', exact: true })
    .click()
  const route = await held
  await page
    .getByRole('alertdialog')
    .getByRole('button', { name: 'Cancel', exact: true })
    .click()
  await page.getByRole('link', { name: 'Posts', exact: true }).first().click()
  await expect(
    page.getByRole('link', { name: 'Hello world', exact: true }),
  ).toHaveCount(0)
  await route.abort('failed')
  await page.unroute('**/*')
  await expect(
    page.getByRole('link', { name: 'Hello world', exact: true }),
  ).toBeVisible()
  await page.getByRole('link', { name: 'Hello world', exact: true }).click()
  await expect(title(page)).toHaveValue('Draft kept after failed delete')
})

test('confirmed delete removes the matching draft after leaving the editor', async ({
  page,
}) => {
  await page.goto(entry)
  await title(page).fill('Discard only after confirmed delete')
  await expect
    .poll(() => drafts(page))
    .toMatchObject([
      { value: { title: 'Discard only after confirmed delete' } },
    ])
  await page.getByRole('button', { name: 'Entry actions' }).click()
  await page.getByRole('menuitem', { name: 'Delete', exact: true }).click()
  const dialog = page.getByRole('alertdialog')
  await expect(dialog).toContainText('local draft will also be discarded')
  const held = holdWrite(page)
  await dialog.getByRole('button', { name: 'Delete', exact: true }).click()
  const route = await held
  await dialog.getByRole('button', { name: 'Cancel', exact: true }).click()
  await overview(page).click()
  expect(await drafts(page)).toHaveLength(1)
  await route.continue()
  await page.unroute('**/*')
  await expect(page.getByText('File deleted', { exact: true })).toBeVisible()
  expect(await drafts(page)).toHaveLength(0)
  await expect(page).toHaveURL(/\/pagescms\/fixture\/main$/)
  await page.goto(entry)
  await expect(page.getByText('Page not found', { exact: true })).toBeVisible()
  await expect(
    page.getByRole('button', { name: 'Manage draft', exact: true }),
  ).toHaveCount(0)
})

test('a lost save response reconciles newer edits on reload without another write', async ({
  page,
}) => {
  await page.goto(entry)
  await expect(title(page)).toBeVisible()
  await title(page).fill('Committed before response was lost')
  const held = holdWrite(page, true)
  await save(page).click()
  const route = await held
  await title(page).fill('Later edit retained across reload')
  await overview(page).click()
  const response = await route.fetch()
  expect(response.ok()).toBe(true)
  const failureMessage = expect(
    page.getByText(
      'Could not complete the file operation. Your local draft is retained.',
    ),
  ).toBeVisible()
  await route.abort('failed')
  await failureMessage
  await page.unroute('**/*')
  const originalSha = (await drafts(page))[0].baseSha
  await page.reload()
  await resumeDraft(page).click()
  await expect(title(page)).toHaveValue('Later edit retained across reload')
  const recovered = await drafts(page)
  expect(recovered[0].baseSha).not.toBe(originalSha)
  expect(recovered[0].pendingSave).toBeUndefined()
  await save(page).click()
  await expect(page.getByText('File saved', { exact: true })).toBeVisible()
  await page.reload()
  await expect(title(page)).toHaveValue('Later edit retained across reload')
})

test('delete never discards a draft changed in another tab after submission', async ({
  page,
  context,
}) => {
  await page.goto(entry)
  await title(page).fill('First draft')
  await overview(page).click()
  await resumeDraft(page).click()
  const second = await context.newPage()
  await second.goto(entry)
  await expect(title(second)).toHaveValue('First draft')
  await page.getByRole('button', { name: 'Entry actions' }).click()
  await page.getByRole('menuitem', { name: 'Delete', exact: true }).click()
  const held = holdWrite(page)
  await page
    .getByRole('alertdialog')
    .getByRole('button', { name: 'Delete', exact: true })
    .click()
  const route = await held
  await title(second).fill('Newer draft from another tab')
  await expect
    .poll(async () => JSON.stringify(await drafts(second)))
    .toContain('Newer draft from another tab')
  await page
    .getByRole('alertdialog')
    .getByRole('button', { name: 'Cancel', exact: true })
    .click()
  await overview(page).click()
  await route.continue()
  await page.unroute('**/*')
  await expect(
    page.getByText('Playwright Editor deleted hello.md from Posts', {
      exact: true,
    }),
  ).toBeVisible()
  await expect(page.getByRole('list', { name: 'Local drafts' })).toContainText(
    'Newer draft from another tab',
  )
  await expect(
    page
      .getByRole('list', { name: 'Local drafts' })
      .getByRole('link', { name: 'Newer draft from another tab', exact: true }),
  ).toBeVisible()
  await expect(
    page.getByRole('list', { name: 'Local drafts' }).getByRole('button', {
      name: 'Actions for Newer draft from another tab',
      exact: true,
    }),
  ).toBeVisible()
  expect((await drafts(page))[0].value).toMatchObject({
    title: 'Newer draft from another tab',
  })
})

test('an unavailable background collection refresh cannot fail a confirmed save', async ({
  page,
}) => {
  await page.goto(collection)
  await page.getByRole('link', { name: 'Hello world', exact: true }).click()
  await title(page).fill('Confirmed without list refresh')
  const held = holdWrite(page)
  await save(page).click()
  const route = await held
  await page.getByRole('link', { name: 'Posts', exact: true }).first().click()
  await expect(
    page.getByRole('link', { name: /Confirmed without list refresh/ }),
  ).toBeVisible()
  await route.continue()
  await page.unroute('**/*')
  await page.route('**/api/collections**', async (request) => {
    if (request.request().method() === 'GET') await request.abort('failed')
    else await request.continue()
  })
  await expect(page.getByText('File saved', { exact: true })).toBeVisible()
  await page
    .getByRole('link', { name: 'Confirmed without list refresh', exact: true })
    .click()
  await expect(title(page)).toHaveValue('Confirmed without list refresh')
  await expect(save(page)).toBeDisabled()
  expect(await drafts(page)).toHaveLength(0)
})

test('resuming a pending creation opens its confirmed entry when the request completes', async ({
  page,
}) => {
  await page.goto(collection)
  await page.getByRole('link', { name: 'New entry', exact: true }).click()
  await title(page).fill('Resumed pending creation')
  const held = holdWrite(page)
  await page.getByRole('button', { name: 'Create entry', exact: true }).click()
  const route = await held
  await overview(page).click()
  await resumeDraft(page).click()
  await expect(title(page)).toHaveValue('Resumed pending creation')
  await expect(
    page.getByRole('button', { name: 'Create entry', exact: true }),
  ).toBeDisabled()
  await route.continue()
  await page.unroute('**/*')
  await expect(page.getByText('File created', { exact: true })).toBeVisible()
  await expect(page).toHaveURL(/\/collection\/posts\/entry\/content\/posts\//)
  await expect(title(page)).toHaveValue('Resumed pending creation')
})
