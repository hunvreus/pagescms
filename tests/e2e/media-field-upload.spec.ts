import type { Route } from '@playwright/test'
import { expect, test } from './test'

test('a completed file upload preserves newer selections and other edited fields', async ({
  page,
}) => {
  await page.goto('/github/pagescms/fixture/main/file/field-parity')
  const removeFirst = page.getByRole('button', {
    name: 'Remove public/images/parity-a.txt',
    exact: true,
  })
  await expect(removeFirst).toBeVisible()
  await page.waitForLoadState('networkidle')
  let receive!: (route: Route) => void
  const held = new Promise<Route>((resolve) => {
    receive = resolve
  })
  let intercepted = false
  await page.route('**/api/media/uploads', async (route) => {
    if (!intercepted && route.request().method() === 'POST') {
      intercepted = true
      receive(route)
    } else await route.continue()
  })
  await page.locator('input[type="file"]').setInputFiles({
    name: 'Parity Upload.TXT',
    mimeType: 'text/plain',
    buffer: Buffer.from('upload'),
  })
  const pending = await held
  await removeFirst.click()
  await page.getByLabel('Date', { exact: true }).fill('2026-10-04')
  await pending.continue()
  await page.unroute('**/api/media/uploads')
  await expect(
    page.getByRole('button', {
      name: 'Remove public/images/parity-upload.txt',
      exact: true,
    }),
  ).toBeVisible()
  await expect(removeFirst).toHaveCount(0)
  await expect(page.getByLabel('Date', { exact: true })).toHaveValue(
    '2026-10-04',
  )
  await page.getByRole('button', { name: 'Save', exact: true }).click()
  await expect(page.getByText('File saved', { exact: true })).toBeVisible()
  await page.reload()
  await expect(
    page.getByRole('button', {
      name: 'Remove public/images/parity-upload.txt',
      exact: true,
    }),
  ).toBeVisible()
  await expect(removeFirst).toHaveCount(0)
  await expect(page.getByLabel('Date', { exact: true })).toHaveValue(
    '2026-10-04',
  )
})

test('skipping every upload preserves existing repeated selections in a unique field', async ({
  page,
}) => {
  await page.route('**/api/files?**', async (route) => {
    const response = await route.fetch()
    const data = await response.json()
    const field = data.fields.find(
      (item: { name: string }) => item.name === 'files',
    )
    field.options.unique = true
    data.content.files = [
      'public/images/parity-a.txt',
      'public/images/parity-a.txt',
    ]
    await route.fulfill({ response, json: data })
  })
  await page.goto('/github/pagescms/fixture/main/file/field-parity')
  const original = page.getByRole('button', {
    name: 'Remove public/images/parity-a.txt',
    exact: true,
  })
  await expect(original).toHaveCount(2)
  const file = {
    name: 'hero.svg',
    mimeType: 'image/svg+xml',
    buffer: Buffer.from('<svg/>'),
  }
  await page.locator('input[type="file"]').setInputFiles([file, file])
  const dialog = page.getByRole('dialog', { name: '“hero.svg” already exists' })
  await dialog.getByRole('checkbox', { name: 'Apply to All' }).check()
  await dialog.getByRole('button', { name: 'Skip', exact: true }).click()
  await expect(dialog).toHaveCount(0)
  await expect(
    page.getByText('Uploading 2 of 2 files…', { exact: true }),
  ).toHaveCount(0)
  await expect(original).toHaveCount(2)
  await expect(
    page.getByRole('button', { name: 'Save', exact: true }),
  ).toBeDisabled()
})

test('a single image preview ends at the bottom of its field', async ({
  page,
}) => {
  await page.goto(
    '/github/pagescms/fixture/main/collection/languages/entry/content/languages/hello.json',
  )
  const field = page.locator('[data-slot="field"]').filter({
    has: page.getByRole('button', { name: /Remove .*hero\.svg/ }),
  })
  const preview = field.locator('[title$="hero.svg"]').first()
  await expect(preview).toBeVisible()
  const fieldBox = await field.boundingBox()
  const previewBox = await preview.boundingBox()
  expect(fieldBox).toBeTruthy()
  expect(previewBox).toBeTruthy()
  expect(fieldBox!.y + fieldBox!.height).toBeCloseTo(
    previewBox!.y + previewBox!.height,
    0,
  )
})

test('an empty image waits for the picker before loading the media library', async ({
  page,
}) => {
  const listings: string[] = []
  page.on('request', (request) => {
    if (new URL(request.url()).pathname === '/api/media')
      listings.push(request.url())
  })
  await page.goto(
    '/github/pagescms/fixture/main/collection/posts/entry/content/posts/hello.md',
  )
  const select = page.getByRole('button', { name: 'Select', exact: true })
  await expect(select).toBeEnabled()
  await page.waitForLoadState('networkidle')
  expect(listings).toHaveLength(0)
  const listing = page.waitForResponse(
    (response) => new URL(response.url()).pathname === '/api/media',
  )
  await select.click()
  expect((await listing).ok()).toBe(true)
})

test('cancelling a batch on mobile preserves existing selections and the in-flight file', async ({
  page,
}) => {
  await page.setViewportSize({ width: 390, height: 844 })
  await page.goto('/github/pagescms/fixture/main/file/field-parity')
  const file = (name: string) => ({
    name,
    mimeType: 'text/plain',
    buffer: Buffer.from('hello'),
  })
  let receive!: (route: Route) => void
  const held = new Promise<Route>((resolve) => {
    receive = resolve
  })
  await page.route('**/api/media/uploads', (route) => receive(route), {
    times: 1,
  })
  await page
    .locator('input[type="file"]')
    .setInputFiles([file('start.txt'), file('later.txt')])
  const current = await held
  await page.getByRole('button', { name: 'Cancel', exact: true }).click()
  await current.continue()
  await expect(
    page.getByText('1 of 2 files uploaded', { exact: true }),
  ).toBeVisible()
  for (const name of ['parity-a', 'start'])
    await expect(
      page.getByRole('button', {
        name: 'Remove public/images/' + name + '.txt',
      }),
    ).toBeVisible()
  await expect(page.getByText('later.txt')).toHaveCount(0)
})
