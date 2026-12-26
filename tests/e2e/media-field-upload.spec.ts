import type { Locator, Route } from '@playwright/test'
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

async function dropFiles(target: Locator, names: string[]) {
  await target.evaluate((element, files) => {
    const dataTransfer = new DataTransfer()
    for (const name of files)
      dataTransfer.items.add(
        new File(['<svg/>'], name, { type: 'image/svg+xml' }),
      )
    for (const type of ['dragover', 'drop'])
      element.dispatchEvent(
        new DragEvent(type, { dataTransfer, bubbles: true, cancelable: true }),
      )
  }, names)
}

test('a populated single image accepts a replacement or one dropped file', async ({
  page,
}) => {
  await page.goto(
    '/github/pagescms/fixture/main/collection/languages/entry/content/languages/hello.json',
  )
  const replace = page.getByRole('button', { name: /Replace .*hero\.svg/ })
  await replace.click()
  const picker = page.getByRole('dialog', { name: 'Choose images' })
  const viewport = picker
    .locator('[data-slot="scroll-area-viewport"]')
    .filter({ has: page.locator('[data-media-path$="hero.svg"]') })
  const selected = picker.locator('[data-media-path$="hero.svg"]')
  await expect(selected).toBeVisible()
  await expect
    .poll(
      async () => {
        const bounds = await viewport.boundingBox()
        const tile = await selected.boundingBox()
        return tile && bounds ? tile.y - bounds.y : 0
      },
      { timeout: 2500 },
    )
    .toBeGreaterThanOrEqual(4)
  await picker.getByText('cover.svg', { exact: true }).click()
  await picker.getByRole('button', { name: 'Select', exact: true }).click()
  const cover = page.locator('[title$="cover.svg"]').first()
  await expect(cover).toBeVisible()
  await dropFiles(cover, ['one.svg', 'two.svg'])
  await expect(page.getByText('Choose only one file.')).toBeVisible()
  await dropFiles(cover, ['replacement.svg'])
  await expect(page.locator('[title$="replacement.svg"]').first()).toBeVisible()
  await expect(cover).toHaveCount(0)
  await page.getByRole('button', { name: 'Save', exact: true }).click()
  await expect(page.getByText('File saved', { exact: true })).toBeVisible()
  await page.reload()
  await expect(page.locator('[title$="replacement.svg"]').first()).toBeVisible()
})

test('drops append to a list, reject overflow and allow targeted replacement at capacity', async ({
  page,
}) => {
  await page.setViewportSize({ width: 390, height: 844 })
  await page.route('**/api/files?**', async (route) => {
    const response = await route.fetch()
    const data = await response.json()
    data.fields.find(
      (item: { name: string }) => item.name === 'files',
    ).options.multiple = { max: 2 }
    data.content.files = ['public/images/parity-a.txt']
    await route.fulfill({ response, json: data })
  })
  let uploads = 0
  page.on('request', (request) => {
    if (
      request.url().endsWith('/api/media/uploads') &&
      request.method() === 'POST'
    )
      uploads++
  })
  await page.goto('/github/pagescms/fixture/main/file/field-parity')
  const first = page.getByRole('button', { name: /Replace .*parity-a\.txt/ })
  await dropFiles(first, ['one.svg', 'two.svg'])
  await expect(page.getByText('Choose only one file.')).toBeVisible()
  expect(uploads).toBe(0)
  await dropFiles(first, ['added.svg'])
  const second = page.getByRole('button', { name: /Replace .*added\.svg/ })
  await expect(second).toBeVisible()
  const select = page.getByRole('button', { name: 'Select', exact: true })
  const upload = page.getByRole('button', { name: 'Upload', exact: true })
  await expect(select).toBeVisible()
  await expect(select).toBeDisabled()
  await expect(upload).toBeVisible()
  await expect(upload).toBeDisabled()
  await expect(page.locator('input[type="file"]')).toBeDisabled()
  await dropFiles(second, ['extra.svg'])
  await expect(
    page.getByText('This field is full. Replace or remove a file first.'),
  ).toBeVisible()
  expect(uploads).toBe(1)
  await first.click()
  const picker = page.getByRole('dialog', { name: 'Choose files' })
  await picker.getByText('cover.svg', { exact: true }).click()
  await picker.getByRole('button', { name: 'Select', exact: true }).click()
  await expect(first).toHaveCount(0)
  await expect(
    page.getByRole('button', { name: /Replace .*cover\.svg/ }),
  ).toBeVisible()
  await expect(second).toBeVisible()
  await page.getByRole('button', { name: /Remove .*added\.svg/ }).click()
  await expect(select).toBeEnabled()
  await expect(upload).toBeEnabled()
})

test('dropping in the replacement picker leaves the field untouched until confirmed', async ({
  page,
}) => {
  await page.goto(
    '/github/pagescms/fixture/main/collection/languages/entry/content/languages/hello.json',
  )
  const original = page.getByRole('button', { name: /Replace .*hero\.svg/ })
  await original.click()
  const picker = page.getByRole('dialog', { name: 'Choose images' })
  const target = picker.getByText('cover.svg', { exact: true })
  await dropFiles(target, ['pending.svg'])
  await expect(picker.getByText('pending.svg', { exact: true })).toBeVisible()
  await page.keyboard.press('Escape')
  await expect(original).toBeVisible()
  await expect(
    page.getByRole('button', { name: 'Save', exact: true }),
  ).toBeDisabled()
})

test('reordering images preserves the mounted thumbnails', async ({ page }) => {
  await page.route('**/api/files?**', async (route) => {
    const response = await route.fetch()
    const data = await response.json()
    const field = data.fields.find(
      (item: { name: string }) => item.name === 'files',
    )
    field.type = 'image'
    data.content.files = ['public/images/hero.svg', 'public/images/cover.svg']
    await route.fulfill({ response, json: data })
  })
  await page.goto('/github/pagescms/fixture/main/file/field-parity')
  const hero = page.locator('[title="public/images/hero.svg"]').first()
  const cover = page.locator('[title="public/images/cover.svg"]').first()
  await expect(hero).toBeVisible()
  const thumbnails = await page
    .locator('[title^="public/images/"] img')
    .elementHandles()
  expect(thumbnails).toHaveLength(2)
  const target = await cover.boundingBox()
  if (!target) throw new Error('Missing cover thumbnail')
  await hero.hover()
  await page.mouse.down()
  await page.mouse.move(
    target.x + target.width / 2,
    target.y + target.height / 2,
    { steps: 15 },
  )
  await expect(page.getByRole('status')).toContainText(
    'public/images/cover.svg',
  )
  await page.mouse.up()
  await expect(
    page.getByRole('button', { name: /Replace .*svg/ }).first(),
  ).toHaveAccessibleName(/cover\.svg/)
  for (const thumbnail of thumbnails)
    expect(await thumbnail.evaluate((node) => node.isConnected)).toBe(true)
})

test('picker rejects an oversized drop before writing and accepts the remaining slot', async ({
  page,
}) => {
  await page.route('**/api/files?**', async (route) => {
    const response = await route.fetch()
    const data = await response.json()
    data.fields.find(
      (item: { name: string }) => item.name === 'files',
    ).options.multiple = { max: 2 }
    data.content.files = ['public/images/parity-a.txt']
    await route.fulfill({ response, json: data })
  })
  const requests: string[] = []
  page.on('request', (request) => {
    if (
      request.method() === 'POST' &&
      request.url().endsWith('/api/media/uploads')
    )
      requests.push(request.url())
  })
  await page.goto('/github/pagescms/fixture/main/file/field-parity')
  await page
    .locator('[data-field-path="files"]')
    .getByRole('button', { name: 'Select', exact: true })
    .click()
  const picker = page.getByRole('dialog', { name: 'Choose files' })
  const file = picker.getByText('cover.svg', { exact: true })
  await dropFiles(file, ['first.svg', 'second.svg'])
  await expect(page.getByText('Choose only one file.')).toBeVisible()
  expect(requests).toHaveLength(0)
  await dropFiles(file, ['fits.svg'])
  await expect(picker.getByRole('checkbox', { name: 'fits.svg' })).toBeChecked()
  await expect(
    picker.getByRole('checkbox', { name: 'parity-a.txt' }),
  ).toBeChecked()
  await expect(
    picker.getByRole('button', { name: 'Upload', exact: true }),
  ).toBeDisabled()
  expect(requests).toHaveLength(1)
})

test('a late drop upload cannot overwrite a newer image choice', async ({
  page,
}) => {
  await page.goto(
    '/github/pagescms/fixture/main/collection/languages/entry/content/languages/hello.json',
  )
  const replace = page.getByRole('button', { name: /Replace .*hero\.svg/ })
  const picker = page.getByRole('dialog', { name: 'Choose images' })
  let receive!: (route: Route) => void
  const held = new Promise<Route>((resolve) => {
    receive = resolve
  })
  await page.route('**/api/media/uploads', (route) => receive(route), {
    times: 1,
  })
  await dropFiles(replace, ['slow.svg'])
  const request = await held
  await replace.click()
  await picker.getByRole('checkbox', { name: 'cover.svg' }).click()
  await picker.getByRole('button', { name: 'Select', exact: true }).click()
  const cover = page.getByRole('button', { name: /Replace .*cover\.svg/ })
  await expect(cover).toBeVisible()
  const committed = page.waitForResponse('**/api/media/files')
  await request.continue()
  expect((await committed).ok()).toBe(true)
  await expect(page.getByText('1 file uploaded', { exact: true })).toBeVisible()
  await expect(cover).toBeVisible()
})
