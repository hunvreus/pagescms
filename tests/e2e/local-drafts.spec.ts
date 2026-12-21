import { expect, test } from './test'
import type { Page } from '@playwright/test'

const entry =
  '/github/pagescms/fixture/main/collection/posts/entry/content/posts/hello.md'
test.setTimeout(60_000)

async function expectDraft(page: Page, text: string) {
  await expect
    .poll(() =>
      page.evaluate(
        () =>
          new Promise<string>((resolve, reject) => {
            const request = indexedDB.open('pagescms-local-files')
            request.onsuccess = () => {
              const read = request.result
                .transaction('drafts')
                .objectStore('drafts')
                .getAll()
              read.onsuccess = () => {
                request.result.close()
                resolve(JSON.stringify(read.result.map((draft) => draft.value)))
              }
              read.onerror = () => reject(read.error)
            }
            request.onerror = () => reject(request.error)
          }),
      ),
    )
    .toContain(text)
}

test('recovers local draft persistence after the browser closes its IndexedDB connection', async ({
  page,
}) => {
  await page.addInitScript(() => {
    const connections: IDBDatabase[] = []
    Object.assign(window, { draftTestConnections: connections })
    const open = indexedDB.open.bind(indexedDB)
    indexedDB.open = (...args: Parameters<IDBFactory['open']>) => {
      const request = open(...args)
      request.addEventListener('success', () =>
        connections.push(request.result),
      )
      return request
    }
  })
  await page.goto(entry)
  const title = page.getByRole('textbox', { name: 'Title', exact: true })
  await title.fill('Draft before connection loss')
  await expectDraft(page, 'Draft before connection loss')
  await page.evaluate(() => {
    const { draftTestConnections } = window as unknown as {
      draftTestConnections: IDBDatabase[]
    }
    for (const connection of draftTestConnections) {
      connection.close()
      connection.dispatchEvent(new Event('close'))
    }
  })
  await title.fill('Draft after connection loss')
  await expectDraft(page, 'Draft after connection loss')
})

for (const width of [1280, 390]) {
  test(`discarding an editor draft requires confirmation at ${width}px`, async ({
    page,
  }) => {
    await page.setViewportSize({ width, height: 900 })
    await page.goto(entry)
    await page.waitForLoadState('networkidle')
    const title = page.getByRole('textbox', { name: 'Title', exact: true })
    const original = await title.inputValue()
    await title.fill('Keep this until I confirm discard')
    await expectDraft(page, 'Keep this until I confirm discard')

    await page.getByRole('button', { name: /^Local draft:/ }).click()
    await page
      .getByRole('button', { name: 'Discard draft', exact: true })
      .click()
    const confirmation = page.getByRole('alertdialog', {
      name: 'Discard local draft?',
    })
    await expect(confirmation).toBeVisible()
    await expectDraft(page, 'Keep this until I confirm discard')
    await confirmation
      .getByRole('button', { name: 'Cancel', exact: true })
      .click()
    await expect(confirmation).not.toBeVisible()
    await expect(title).toHaveValue('Keep this until I confirm discard')
    await expectDraft(page, 'Keep this until I confirm discard')

    await page
      .getByRole('button', { name: 'Discard draft', exact: true })
      .click()
    await confirmation
      .getByRole('button', { name: 'Discard draft', exact: true })
      .click()
    await expect(confirmation).not.toBeVisible()
    await expect(title).toHaveValue(original)
    await expect(
      page.getByRole('button', { name: 'Save', exact: true }),
    ).toBeDisabled()
    await page.reload()
    await expect(title).toHaveValue(original)
  })
}

test('structured drafts survive reload and successful file saves clear them', async ({
  page,
}) => {
  await page.goto(entry)
  const title = page.getByRole('textbox', { name: 'Title', exact: true })
  await page.waitForLoadState('networkidle')
  await expect(
    page.getByText('Loading local draft…', { exact: true }),
  ).toHaveCount(0)
  await title.fill('Local recovered title')
  await expectDraft(page, 'Local recovered title')
  await expect(
    page.getByRole('img', { name: 'Unsaved changes', exact: true }),
  ).toHaveCount(0)
  await page.reload()
  await expect(title).toHaveValue('Local recovered title')
  await expectDraft(page, 'Local recovered title')
  await page.getByRole('button', { name: 'Save', exact: true }).click()
  await expect(page.getByText('File saved', { exact: true })).toBeVisible()
  await expect
    .poll(() =>
      page.evaluate(
        () =>
          new Promise<number>((resolve, reject) => {
            const request = indexedDB.open('pagescms-local-files')
            request.onsuccess = () => {
              const count = request.result
                .transaction('drafts')
                .objectStore('drafts')
                .count()
              count.onsuccess = () => resolve(count.result)
              count.onerror = () => reject(count.error)
            }
          }),
      ),
    )
    .toBe(0)
  await page.reload()
  await expect(title).toHaveValue('Local recovered title')
  await expect(
    page.getByRole('button', { name: 'Save', exact: true }),
  ).toBeDisabled()
})

test('failed saves keep recoverable content and retry through the original file save', async ({
  page,
}) => {
  await page.goto(entry)
  const title = page.getByRole('textbox', { name: 'Title', exact: true })
  await page.waitForLoadState('networkidle')
  await title.fill('Keep this after failure')
  await expectDraft(page, 'Keep this after failure')
  await page.route('**/*', async (route) => {
    if (['POST', 'PATCH', 'DELETE'].includes(route.request().method()))
      await route.abort('failed')
    else await route.continue()
  })
  await page.getByRole('button', { name: 'Save', exact: true }).click()
  await expect(
    page.getByRole('button', { name: 'Save', exact: true }),
  ).toBeEnabled()
  await page.unroute('**/*')
  await page.reload()
  await expect(title).toHaveValue('Keep this after failure')
  await page.getByRole('button', { name: 'Save', exact: true }).click()
  await expect(page.getByText('File saved', { exact: true })).toBeVisible()
})

test('Duplicate creates an independent local draft in the selected file language', async ({
  page,
}) => {
  const base = '/github/pagescms/fixture/main/collection/languages'
  await page.goto(base + '?locale=fr')
  await page.getByRole('button', { name: 'Actions for hello.fr.json' }).click()
  await page.getByRole('menuitem', { name: 'Duplicate', exact: true }).click()
  await expect(page).toHaveURL(/\/new\?.*draft=/)
  const title = page.getByRole('textbox', { name: 'Title', exact: true })
  await expect(title).toHaveValue('Bonjour')
  await expectDraft(page, 'hero.svg')
  await page.reload()
  await expect(title).toHaveValue('Bonjour')
  await title.fill('Bonjour encore')
  await page.getByRole('button', { name: 'Create entry', exact: true }).click()
  await expect(page).toHaveURL(/bonjour-encore\.fr\.json/)
  await page.goto(base + '/entry/content/languages/hello.fr.json')
  await expect(title).toHaveValue('Bonjour')
})

test('Duplicate from the open entry saves two copies with an unchanged primary field', async ({
  page,
}) => {
  const original =
    '/github/pagescms/fixture/main/collection/languages/entry/content/languages/hello.fr.json'
  const title = page.getByRole('textbox', { name: 'Title', exact: true })
  for (const ending of ['bonjour.fr.json', 'bonjour-1.fr.json']) {
    await page.goto(original)
    await page.getByRole('button', { name: 'Entry actions' }).click()
    await page.getByRole('menuitem', { name: 'Duplicate', exact: true }).click()
    await expect(page).toHaveURL(/\/new\?.*draft=/)
    await expect(title).toHaveValue('Bonjour')
    const sourceMode = ending === 'bonjour-1.fr.json'
    if (sourceMode)
      await page
        .getByRole('radiogroup', { name: 'Body mode' })
        .getByRole('radio', { name: 'Source', exact: true })
        .click()
    const body = page.getByRole('textbox', {
      name: sourceMode ? 'Body source' : 'Body',
      exact: true,
    })
    let release!: () => void
    const gate = new Promise<void>((resolve) => {
      release = resolve
    })
    await page.route('**/api/entries**', async (route) => {
      if (route.request().method() === 'POST') await gate
      await route.continue()
    })
    await page
      .getByRole('button', { name: 'Create entry', exact: true })
      .click()
    try {
      await expect(title).toBeDisabled()
      await expect(title).toHaveCSS('opacity', '0.5')
      await expect(body).toBeDisabled()
      if (!sourceMode)
        await expect(body).toHaveAttribute('contenteditable', 'false')
      await expect(body).toHaveCSS('opacity', '0.5')
    } finally {
      release()
    }
    await expect(page).toHaveURL((url) => url.pathname.endsWith('/' + ending))
    await expect(title).toHaveValue('Bonjour')
    await page.unroute('**/api/entries**')
  }
})

test('the entry menu omits Duplicate when creation is disabled', async ({
  page,
}) => {
  await page.route('**/api/collections?**', async (route) => {
    const response = await route.fetch()
    const data = await response.json()
    data.collection.operations.create = false
    await route.fulfill({ response, json: data })
  })
  await page.goto('/github/pagescms/fixture/main/collection/posts')
  await page.getByRole('button', { name: 'Actions for hello.md' }).click()
  await expect(page.getByRole('menu')).toBeVisible()
  await expect(page.getByRole('menuitem', { name: 'Duplicate' })).toHaveCount(0)
})

test('new-entry drafts restore before creation', async ({ page }) => {
  await page.goto('/github/pagescms/fixture/main/collection/posts/new')
  const title = page.getByRole('textbox', { name: 'Title', exact: true })
  await page.waitForLoadState('networkidle')
  await title.fill('Draft before creation')
  await expectDraft(page, 'Draft before creation')
  await page.addInitScript(() => {
    const open = indexedDB.open.bind(indexedDB)
    indexedDB.open = (...args: Parameters<IDBFactory['open']>) => {
      const request = open(...args)
      request.addEventListener(
        'success',
        (event) => {
          if (!request.result.objectStoreNames.contains('drafts')) return
          event.stopImmediatePropagation()
          window.addEventListener(
            'resume-draft-read',
            () => request.dispatchEvent(new Event('success')),
            { once: true },
          )
        },
        { once: true },
      )
      return request
    }
  })
  await page.reload()
  await expect(
    page.getByRole('button', { name: 'Create entry', exact: true }),
  ).toBeDisabled()
  const pending = page.getByRole('status', { name: 'Loading editor fields' })
  await expect(pending.getByText('Title', { exact: true })).toBeVisible()
  await expect(pending.getByText('Body', { exact: true })).toBeVisible()
  await expect(title).toHaveCount(0)
  await page.evaluate(() =>
    window.dispatchEvent(new Event('resume-draft-read')),
  )
  await expect(title).toHaveValue('Draft before creation')
  await page.getByRole('button', { name: 'Create entry', exact: true }).click()
  await expect(page).toHaveURL(/\/entry\//)
  await expect(title).toHaveValue('Draft before creation')
})

test('another tab cannot silently overwrite a newer local draft', async ({
  page,
  context,
}) => {
  await page.goto(entry)
  const title = page.getByRole('textbox', { name: 'Title', exact: true })
  await page.waitForLoadState('networkidle')
  await title.fill('First revision')
  await expectDraft(page, 'First revision')
  const second = await context.newPage()
  await second.goto(entry)
  const secondTitle = second.getByRole('textbox', {
    name: 'Title',
    exact: true,
  })
  await expect(secondTitle).toHaveValue('First revision')
  await secondTitle.fill('Newer revision in second tab')
  await expectDraft(second, 'Newer revision in second tab')
  await page.waitForLoadState('networkidle')
  await title.fill('Stale tab revision')
  await expect(
    page.getByRole('button', { name: 'Local draft: needs attention' }),
  ).toBeVisible()
  await expect(
    page.getByRole('dialog', { name: 'Local draft', exact: true }),
  ).toContainText(
    'This draft changed in another tab. Reload before continuing.',
  )
  await page.reload()
  await expect(title).toHaveValue('Newer revision in second tab')
})

test('raw content drafts survive reload', async ({ page }) => {
  await page.goto('/github/pagescms/fixture/main/file/raw-code')
  await page.waitForLoadState('networkidle')
  const source = page.getByRole('textbox', {
    name: 'Entry source',
    exact: true,
  })
  await source.fill('const draftValue = 42;')
  await expectDraft(page, 'const draftValue = 42;')
  await page.reload()
  await expect(source).toHaveText('const draftValue = 42;')
  await page.getByRole('button', { name: 'Save', exact: true }).click()
  await expect(page.getByText('File saved', { exact: true })).toBeVisible()
})

test('restored drafts require review before replacing a remotely changed field', async ({
  page,
  browser,
  context,
  isolation,
}) => {
  await page.goto(entry)
  await page.waitForLoadState('networkidle')
  const title = page.getByRole('textbox', { name: 'Title', exact: true })
  await title.fill('My local unsaved edit')
  await expectDraft(page, 'My local unsaved edit')
  const otherContext = await browser.newContext({
    storageState: await context.storageState(),
    extraHTTPHeaders: { 'x-pagescms-e2e-scope': isolation.scope },
  })
  try {
    const other = await otherContext.newPage()
    await other.goto(new URL(entry, page.url()).href)
    await other.waitForLoadState('networkidle')
    const otherTitle = other.getByRole('textbox', {
      name: 'Title',
      exact: true,
    })
    await otherTitle.fill('Other editor published this')
    await other.getByRole('button', { name: 'Save', exact: true }).click()
    await expect(other.getByText('File saved', { exact: true })).toBeVisible()
    await page.reload()
    await expect(title).toHaveValue('My local unsaved edit')
    await page.getByRole('button', { name: 'Save', exact: true }).click()
    const review = page.getByRole('dialog', {
      name: /Some changes need your review|Your changes are ready to combine|Choose which version to keep/,
    })
    await expect(review).toBeVisible()
    await expect(
      review.getByRole('region', { name: 'Title', exact: true }),
    ).toBeVisible()
    await expect(
      review.getByRole('button', { name: 'Save changes' }),
    ).toBeDisabled()
    await review.getByRole('button', { name: 'Cancel', exact: true }).click()
    await expect(title).toHaveValue('My local unsaved edit')
    await other.reload()
    await expect(otherTitle).toHaveValue('Other editor published this')
  } finally {
    await otherContext.close()
  }
})

test('undoing all edits clears the obsolete local draft', async ({ page }) => {
  await page.goto(entry)
  await page.waitForLoadState('networkidle')
  const title = page.getByRole('textbox', { name: 'Title', exact: true })
  const original = await title.inputValue()
  await title.fill('An abandoned local edit')
  await expectDraft(page, 'An abandoned local edit')
  await title.fill(original)
  // Wait for the debounced storage cleanup before reloading.
  await expect
    .poll(() =>
      page.evaluate(
        () =>
          new Promise<number>((resolve, reject) => {
            const request = indexedDB.open('pagescms-local-files')
            request.onsuccess = () => {
              const count = request.result
                .transaction('drafts')
                .objectStore('drafts')
                .count()
              count.onsuccess = () => resolve(count.result)
              count.onerror = () => reject(count.error)
            }
          }),
      ),
    )
    .toBe(0)
  await page.reload()
  await expect(title).toHaveValue(original)
})

test('a draft based on a missing file cannot overwrite a file that appeared later', async ({
  page,
  request,
}) => {
  const target = {
    owner: 'pagescms',
    repo: 'fixture',
    branch: 'main',
    name: 'languages',
    path: 'content/languages/hello.ar.json',
  }
  const editor = `/github/pagescms/fixture/main/collection/languages/entry/${target.path}`
  await page.goto(editor)
  const title = page.getByRole('textbox', { name: 'Title', exact: true })
  await expect(title).toHaveValue('')
  await title.fill('Draft from before the file existed')
  await expectDraft(page, 'Draft from before the file existed')

  const created = await request.patch('/api/entries/structured', {
    headers: {
      origin: new URL(page.url()).origin,
      'x-pagescms-account': 'playwright-user',
    },
    data: {
      ...target,
      sha: null,
      content: { title: 'Published by another editor' },
    },
  })
  await expect(created).toBeOK()
  const published = (await created.json()).entry
  expect(published.content.title).toBe('Published by another editor')
  await page.reload()
  await expect(title).toHaveValue('Draft from before the file existed')
  const write = page.waitForResponse(
    (response) =>
      response.request().method() === 'PATCH' &&
      new URL(response.url()).pathname === '/api/entries/structured',
  )
  await page.getByRole('button', { name: 'Save', exact: true }).click()
  const rejected = await write
  expect(rejected.request().postDataJSON().sha).toBeNull()
  expect(rejected.status()).toBe(409)
  await expect(
    page.getByText('The file changed since the supplied revision', {
      exact: true,
    }),
  ).toBeVisible()
  const stored = await request.get('/api/entries', { params: target })
  await expect(stored).toBeOK()
  expect(await stored.json()).toMatchObject({
    sha: published.sha,
    source: published.source,
  })
  await page.getByRole('link', { name: 'Overview', exact: true }).click()
  await page
    .getByRole('list', { name: 'Local drafts' })
    .getByRole('link')
    .click()
  await expect(title).toHaveValue('Draft from before the file existed')
  await page.getByRole('button', { name: /^Local draft:/ }).click()
  await page.getByRole('button', { name: 'Discard draft', exact: true }).click()
  await page
    .getByRole('alertdialog')
    .getByRole('button', { name: 'Discard draft', exact: true })
    .click()
  await expect(page.getByRole('alertdialog')).toHaveCount(0)
  await page.goto(editor)
  await expect(title).toHaveValue('Published by another editor')
})

test('new entries retain distinct resumable drafts in the same collection', async ({
  page,
}) => {
  const newEntry = '/github/pagescms/fixture/main/collection/posts/new'
  await page.goto(newEntry, { waitUntil: 'commit' })
  const title = page.getByRole('textbox', { name: 'Title', exact: true })
  await title.fill('First new draft')
  await expect(
    page.getByRole('button', { name: /^Local draft:/ }),
  ).toBeVisible()
  const first = page.url()
  expect(first).toContain('draft=')
  await page.goto(newEntry, { waitUntil: 'commit' })
  await title.fill('Second new draft')
  await expect(
    page.getByRole('button', { name: /^Local draft:/ }),
  ).toBeVisible()
  const second = page.url()
  expect(second).not.toBe(first)
  await page.goto(first)
  await expect(title).toHaveValue('First new draft')
  await page.goto(second)
  await expect(title).toHaveValue('Second new draft')
})

for (const width of [390, 1280]) {
  for (const scope of ['repository', 'repository_unverified'])
    test(`${scope} protects an unsaved draft at ${width}px`, async ({
      page,
    }) => {
      await page.setViewportSize({ width, height: 840 })
      await page.goto(entry)
      const title = page.getByRole('textbox', { name: 'Title', exact: true })
      const save = page.getByRole('button', { name: 'Save', exact: true })
      await title.fill('Keep my local edits')
      await expectDraft(page, 'Keep my local edits')
      await page.route('**/api/entries/structured', async (route) => {
        const request = route.request()
        await route.fulfill({
          status: 403,
          json: {
            code: 'access_denied',
            reason: 'permission_denied',
            scope,
            accountId: request.headers()['x-pagescms-account'],
            repository: {
              owner: 'pagescms',
              repo: 'fixture',
              repoId: request.postDataJSON().repoId,
            },
          },
        })
      })
      await save.click()
      await expect(
        page.getByText('Could not save changes', { exact: true }),
      ).toBeVisible()
      if (scope === 'repository_unverified')
        await expect(
          page.getByText('Access could not be verified.', { exact: false }),
        ).toBeVisible()
      await expect(save).toBeDisabled()
      await expect(title).toHaveValue('Keep my local edits')
      const download = page.waitForEvent('download')
      await page
        .getByRole('button', { name: 'Download draft', exact: true })
        .click()
      expect((await download).suggestedFilename()).toBe('content-draft.json')
      await page.route(
        '**/api/entries?*',
        async (route) => {
          const response = await route.fetch()
          await route.fulfill({
            response,
            json: { ...(await response.json()), editable: false },
          })
        },
        { times: 1 },
      )
      const check = page.getByRole('button', { name: 'Check access' })
      await check.click()
      await expect(
        page.getByText(
          'You can view this file, but you cannot save these changes.',
        ),
      ).toBeVisible()
      await expect(save).toBeDisabled()
      await check.click()
      await expect(save).toBeEnabled()
      await expect(title).toHaveValue('Keep my local edits')
    })
}
