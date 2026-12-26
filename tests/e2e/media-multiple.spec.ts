import { expect, test } from './test'
import type { Page } from '@playwright/test'

async function selectionAction(page: Page, name: string) {
  const toolbar = page
    .locator('[data-slot="repository-header-toolbar"]:visible')
    .filter({
      has: page.getByRole('button', { name: 'Selection', exact: true }),
    })
  const trigger = toolbar.getByRole('button', {
    name: 'Selection',
    exact: true,
  })
  await expect(trigger).toBeVisible()
  await trigger.click({ trial: true })
  const selection = (await trigger.boundingBox())!
  const search = (await toolbar
    .locator('[data-slot="input-group"]')
    .boundingBox())!
  expect(selection.x + selection.width).toBeLessThanOrEqual(search.x)
  expect(selection.y).toBeCloseTo(search.y, 0)
  const view = (await page
    .getByRole('radiogroup', { name: 'Media view' })
    .boundingBox())!
  if (Math.abs(view.y - search.y) < 1) {
    expect(view.x - search.x - search.width).toBeCloseTo(
      search.x - selection.x - selection.width,
      0,
    )
  }
  await trigger.click()
  await expect(page.getByRole('menuitem').first()).toHaveText('Clear selection')
  if (await page.getByRole('dialog').isVisible())
    await expect(page.getByRole('menuitem')).toHaveCount(1)
  await page.getByRole('menuitem', { name, exact: true }).click()
  await expect(page.getByRole('menu')).toBeHidden()
}

test('moves selected files together and retries only unfinished deletions', async ({
  page,
}) => {
  await page.goto('/github/pagescms/fixture/main/media/default')
  const button = (name: string) =>
    page
      .getByRole('region', { name: 'Media', exact: true })
      .getByRole('button', { name, exact: true })
  const file = (name: string) =>
    page.getByRole('checkbox', { name, exact: true })
  const header = page.getByRole('checkbox', { name: 'Select page' })
  await expect(header).not.toBeChecked()
  await expect(
    page.getByRole('button', { name: 'Selection', exact: true }),
  ).toHaveCount(0)
  await file('parity-a.txt').click()
  await expect(header).toHaveAttribute('aria-checked', 'mixed')
  await expect(file('parity-a.txt')).toBeChecked()
  await page.getByRole('radio', { name: 'List view' }).click()
  await expect(file('parity-a.txt')).toBeChecked()
  await file('parity-b.txt').click()
  await expect(file('parity-b.txt')).toBeChecked()
  await expect(page.getByText('2 selected')).toBeVisible()
  await selectionAction(page, 'Move to…')
  const move = page.getByRole('dialog', { name: 'Move 2 files' })
  await move.getByRole('treeitem', { name: 'Library' }).click()
  await move.getByRole('button', { name: 'Move', exact: true }).click()
  await expect(move).toBeHidden()
  await expect(
    page.getByRole('button', { name: 'Upload', exact: true }),
  ).toBeEnabled()
  await button('Library').click()
  await page.getByLabel('Search media…').fill('parity-')
  await expect(
    page.getByRole('columnheader').getByRole('checkbox'),
  ).toHaveCount(0)
  await expect(header).not.toBeChecked()
  await header.click()
  await expect(header).toBeChecked()
  await expect(file('parity-a.txt')).toBeChecked()
  await expect(file('parity-b.txt')).toBeChecked()
  await header.click()
  await expect(file('parity-a.txt')).not.toBeChecked()
  await file('parity-a.txt').click()
  await expect(header).toHaveAttribute('aria-checked', 'mixed')
  await header.click()
  await expect(header).toBeChecked()
  await selectionAction(page, 'Delete')
  const dialog = page.getByRole('alertdialog')
  await expect(dialog).toHaveAccessibleName('Delete 2 files?')
  await dialog.getByRole('button', { name: 'Cancel' }).click()
  await expect(dialog).toBeHidden()
  await expect(button('parity-a.txt')).toBeVisible()
  let deletes = 0
  await page.route('**/api/media/**', (route) => {
    if (route.request().method() === 'DELETE' && ++deletes === 2)
      return route.abort()
    return route.continue()
  })
  await selectionAction(page, 'Delete')
  await dialog.getByRole('button', { name: 'Delete' }).click()
  await expect(dialog).toBeHidden()
  await expect(page.getByText('1 selected')).toBeVisible()
  await expect(button('parity-a.txt')).toHaveCount(0)
  await selectionAction(page, 'Delete')
  await dialog.getByRole('button', { name: 'Delete' }).click()
  await expect(dialog).toBeHidden()
  await expect(button('parity-b.txt')).toHaveCount(0)
  expect(deletes).toBe(3)
})

test('selects filtered files on mobile without changing the field until confirmed', async ({
  page,
}) => {
  await page.setViewportSize({ width: 390, height: 844 })
  await page.goto('/github/pagescms/fixture/main/file/field-parity')
  const field = page.locator('[data-field-path="files"]')
  await field.getByRole('button', { name: 'Select', exact: true }).click()
  const dialog = page.getByRole('dialog', { name: 'Choose files' })
  await selectionAction(page, 'Clear selection')
  await dialog.getByLabel('Search media…').fill('parity-')
  await expect(
    dialog.getByRole('button', { name: 'Selection', exact: true }),
  ).toHaveCount(0)
  await dialog.getByRole('checkbox', { name: 'Select page' }).click()
  await expect(
    dialog.getByRole('group', { name: 'Selection', exact: true }),
  ).toContainText('2 selected')
  await dialog.getByRole('radio', { name: 'List view' }).click()
  const table = dialog.locator('[data-slot="table-container"]')
  await expect(table).toBeVisible()
  expect(await table.evaluate((el) => el.scrollWidth <= el.clientWidth)).toBe(
    true,
  )
  const header = dialog.getByRole('checkbox', { name: 'Select page' })
  await expect(header).toBeChecked()
  const checkbox = dialog.getByRole('checkbox', { name: 'parity-b.txt' })
  await expect(checkbox).toBeChecked()
  await checkbox.click()
  await expect(checkbox).not.toBeChecked()
  await expect(header).toHaveAttribute('aria-checked', 'mixed')
  await expect(field.getByText('parity-b.txt', { exact: true })).toHaveCount(1)
  await dialog.getByRole('button', { name: 'Select', exact: true }).click()
  await expect(
    field.getByRole('button', { name: 'Remove public/images/parity-b.txt' }),
  ).toHaveCount(0)
  await expect(
    field.getByRole('button', { name: 'Remove public/images/parity-a.txt' }),
  ).toBeVisible()
})

test('cancelling a slow deletion skips queued files', async ({ page }) => {
  await page.goto('/github/pagescms/fixture/main/media/default')
  await page.getByLabel('Search media…').fill('parity-')
  await page.getByRole('checkbox', { name: 'Select page' }).click()
  await selectionAction(page, 'Delete')
  const dialog = page.getByRole('alertdialog')
  await expect(dialog).toHaveAccessibleName('Delete 2 files?')
  let release!: () => void
  const gate = new Promise<void>((resolve) => {
    release = resolve
  })
  let writes = 0
  await page.route('**/api/media/files', async (route) => {
    writes++
    await gate
    await route.continue()
  })
  const confirm = dialog.getByRole('button', { name: 'Delete' })
  await confirm.evaluate((button: HTMLButtonElement) => {
    button.click()
    button.click()
  })
  await expect(confirm).toBeDisabled()
  await expect.poll(() => writes).toBe(1)
  await dialog.getByRole('button', { name: 'Cancel' }).click()
  await expect(
    page.getByRole('checkbox', { name: 'parity-b.txt' }),
  ).toBeDisabled()
  const upload = page.getByRole('button', { name: 'Upload', exact: true })
  await expect(upload).toBeDisabled()
  release()
  await expect(upload).toBeEnabled()
  await expect(page.getByText('File deleted', { exact: true })).toBeVisible()
  await expect(page.getByText('1 selected')).toBeVisible()
  await expect(page.getByText('parity-b.txt', { exact: true })).toBeVisible()
  expect(writes).toBe(1)
})

test('single-image fields use the library selector and replace the previous choice', async ({
  page,
}) => {
  await page.goto(
    '/github/pagescms/fixture/main/collection/posts/entry/content/posts/hello.md',
  )
  const field = page.locator('[data-field-path="image"]')
  await field.getByRole('button', { name: 'Select', exact: true }).click()
  const dialog = page.getByRole('dialog')
  const toggle = dialog.getByRole('checkbox', { name: 'Select page' })
  const first = dialog.getByRole('checkbox', { name: 'hero.svg' })
  const second = dialog.getByRole('checkbox', { name: 'cover.svg' })
  await expect(toggle).toHaveCount(0)
  await first.click()
  await expect(toggle).toHaveCount(0)
  await expect(dialog.getByText('1 selected', { exact: true })).toBeVisible()
  await dialog.getByRole('radio', { name: 'List view' }).click()
  await second.click({ modifiers: ['Shift'] })
  await expect(first).not.toBeChecked()
  await expect(second).toBeChecked()
  await selectionAction(page, 'Clear selection')
  await expect(toggle).toHaveCount(0)
  await expect(
    dialog.getByRole('button', { name: 'Select', exact: true }),
  ).toBeDisabled()
})

test('Shift-click toggles a range in grid and list without changing other files', async ({
  page,
}) => {
  await page.goto('/github/pagescms/fixture/main/media/default')
  const files = page.locator('[data-media-path]').getByRole('checkbox')
  const shift = { modifiers: ['Shift' as const] }
  await files.nth(0).click()
  await files.nth(1).click()
  await files.nth(3).click(shift)
  await expect(files.nth(2)).toBeChecked()
  await expect(page.getByText('4 selected')).toBeVisible()
  await page.getByRole('radio', { name: 'List view' }).click()
  await files.nth(1).click(shift)
  await expect(files.nth(0)).toBeChecked()
  await expect(page.getByText('1 selected')).toBeVisible()
  await selectionAction(page, 'Clear selection')
  await files.nth(3).click(shift)
  await expect(page.getByText('1 selected')).toBeVisible()
})

for (const colorScheme of ['light', 'dark'] as const) {
  test(`grid selection stands out against the ${colorScheme} picker`, async ({
    page,
  }) => {
    await page.emulateMedia({ colorScheme })
    await page.goto(
      '/github/pagescms/fixture/main/collection/posts/entry/content/posts/hello.md',
    )
    await page
      .locator('[data-field-path="image"]')
      .getByRole('button', { name: 'Select', exact: true })
      .click()
    const dialog = page.getByRole('dialog')
    const tile = dialog.locator('[data-media-path$="/hero.svg"]')
    await tile.getByRole('checkbox').click()
    await expect(tile.getByRole('checkbox')).toBeChecked()
    await page.mouse.move(0, 0)
    // Sample the same strip beside the thumbnail with and without selection.
    // The checkbox alone can be green even when the tile matches the dialog.
    const { x, y, height } = (await tile.boundingBox())!
    const strip = () =>
      page.screenshot({
        clip: {
          x: Math.round(x) - 4,
          y: Math.round(y + height / 2),
          width: 2,
          height: 4,
        },
        animations: 'disabled',
      })
    const highlighted = await strip()
    await tile.getByRole('checkbox').click()
    await expect(tile.getByRole('checkbox')).not.toBeChecked()
    await page.mouse.move(0, 0)
    expect((await strip()).equals(highlighted)).toBe(false)
  })
}

test('Shift-click selects a range in the embedded file picker', async ({
  page,
}) => {
  await page.goto('/github/pagescms/fixture/main/file/field-parity')
  await page
    .locator('[data-field-path="files"]')
    .getByRole('button', { name: 'Select', exact: true })
    .click()
  await selectionAction(page, 'Clear selection')
  const files = page
    .getByRole('dialog')
    .locator('[data-media-path]')
    .getByRole('checkbox')
  await files.nth(0).click()
  await files.nth(2).click({ modifiers: ['Shift'] })
  await expect(files.nth(1)).toBeChecked()
  await expect(files.nth(2)).toBeChecked()
})

test('a move limit blocks the group but leaves smaller files movable individually', async ({
  page,
}) => {
  await page.route('**/api/media?**', async (route) => {
    const response = await route.fetch()
    const body = await response.json()
    body.media.capabilities.maxMoveBytes = 5000000000
    body.entries.find(
      (entry: { name: string }) => entry.name === 'hero.svg',
    ).size = 5000000001
    await route.fulfill({ response, json: body })
  })
  await page.goto('/github/pagescms/fixture/main/media/default')
  await page.getByRole('checkbox', { name: 'Select page' }).click()
  await page.getByRole('button', { name: 'Selection', exact: true }).click()
  const move = page.getByRole('menuitem', { name: 'Move to…' })
  await expect(move).toBeDisabled()
  await page.keyboard.press('Escape')
  await expect(move).toHaveCount(0)
  await page.getByRole('button', { name: 'Actions for cover.svg' }).click()
  await expect(move).toBeEnabled()
  await move.click()
  await expect(page.getByRole('dialog')).toContainText('cover.svg')
})

test('upload-only storage hides library actions but supports picker selections', async ({
  page,
}) => {
  await page.route('**/api/media?**', async (route) => {
    const response = await route.fetch()
    const body = await response.json()
    Object.assign(body.media.capabilities, {
      move: false,
      rename: false,
      remove: false,
    })
    await route.fulfill({ response, json: body })
  })
  await page.goto('/github/pagescms/fixture/main/media/default')
  await expect(page.getByText('hero.svg', { exact: true })).toBeVisible()
  await expect(page.getByRole('checkbox')).toHaveCount(0)
  await page.goto('/github/pagescms/fixture/main/file/field-parity')
  await page
    .locator('[data-field-path="files"]')
    .getByRole('button', { name: 'Select', exact: true })
    .click()
  await selectionAction(page, 'Clear selection')
  const picker = page.getByRole('dialog')
  await picker.getByRole('checkbox', { name: 'Select page' }).click()
  await expect(picker.getByRole('checkbox', { name: 'hero.svg' })).toBeChecked()
})

test('picker follows renamed selections and removes deleted files', async ({
  page,
}) => {
  await page.goto('/github/pagescms/fixture/main/file/field-parity')
  await page
    .locator('[data-field-path="files"]')
    .getByRole('button', { name: 'Select', exact: true })
    .click()
  await selectionAction(page, 'Clear selection')
  await page.getByRole('checkbox', { name: 'parity-a.txt' }).click()
  await page.getByRole('button', { name: 'Actions for parity-a.txt' }).click()
  await page.getByRole('menuitem', { name: 'Rename' }).click()
  const rename = page.getByRole('dialog', { name: 'Rename file' })
  await rename.getByRole('textbox').fill('changed.txt')
  await rename.getByRole('button', { name: 'Rename' }).click()
  await expect(
    page.getByRole('checkbox', { name: 'changed.txt' }),
  ).toBeChecked()
  await page.getByRole('button', { name: 'Actions for changed.txt' }).click()
  await page.getByRole('menuitem', { name: 'Delete' }).click()
  await page
    .getByRole('alertdialog')
    .getByRole('button', { name: 'Delete' })
    .click()
  await expect(
    page
      .getByRole('dialog')
      .getByRole('button', { name: 'Select', exact: true }),
  ).toBeDisabled()
})

test('a dragged batch locks uploads and search and keeps unfinished moves selected on failure', async ({
  page,
}) => {
  await page.goto('/github/pagescms/fixture/main/media/default')
  const check = (name: string) =>
    page.getByRole('checkbox', { name, exact: true })
  await check('parity-a.txt').click()
  await check('parity-b.txt').click()
  let release!: () => void
  const gate = new Promise<void>((resolve) => {
    release = resolve
  })
  let moves = 0
  await page.route('**/api/media/files/path', async (route) => {
    if (++moves === 1) {
      await gate
      return route.continue()
    }
    return route.abort()
  })
  const search = page.getByLabel('Search media…')
  const upload = page.getByRole('button', { name: 'Upload', exact: true })
  const input = page.locator('input[type="file"]').first()
  let uploads = 0
  page.on('request', (request) => {
    if (new URL(request.url()).pathname === '/api/media/uploads') uploads++
  })
  try {
    const file = page.locator('[data-media-path="public/images/parity-a.txt"]')
    const folder = page.locator('[data-media-path="public/images/Library"]')
    const box = (await file.boundingBox())!
    const dest = (await folder.boundingBox())!
    const x = box.x + box.width / 2
    const y = box.y + box.height / 3
    await page.mouse.move(x, y)
    await page.mouse.down()
    await page.mouse.move(x + 16, y)
    await expect(page.locator('[data-media-drag-overlay]')).toBeVisible()
    await page.mouse.move(dest.x + dest.width / 2, dest.y + dest.height / 2, {
      steps: 8,
    })
    await expect(folder).toHaveAttribute('data-drop-active', 'true')
    await page.mouse.up()
    await expect.poll(() => moves).toBe(1)
    await expect(search).toBeDisabled()
    await expect(upload).toBeDisabled()
    await expect(input).toBeDisabled()
    const dataTransfer = await page.evaluateHandle(() => {
      const data = new DataTransfer()
      data.items.add(new File(['test'], 'during-move.txt'))
      return data
    })
    await folder.dispatchEvent('dragenter', { dataTransfer })
    await expect(page.locator('[data-media-upload-overlay]')).toHaveCount(0)
    await folder.dispatchEvent('drop', { dataTransfer })
    // Keyboard activation avoids the drag sensor's brief pointer click suppression.
    await folder
      .getByRole('button', { name: 'Library', exact: true })
      .press('Enter')
    await expect(page).toHaveURL(/media\/default$/)
  } finally {
    release()
  }
  await expect.poll(() => moves).toBe(2)
  await expect(search).toBeEnabled()
  await expect(upload).toBeEnabled()
  await expect(input).toBeEnabled()
  expect(uploads).toBe(0)
  await expect(check('parity-b.txt')).toBeChecked()
  await expect(page.getByText('1 selected')).toBeVisible()
})

test('a failed individual deletion can be retried from the same dialog', async ({
  page,
}) => {
  await page.goto('/github/pagescms/fixture/main/media/default')
  await page.getByRole('button', { name: 'Actions for hero.svg' }).click()
  await page.getByRole('menuitem', { name: 'Delete' }).click()
  const dialog = page.getByRole('alertdialog')
  const confirm = dialog.getByRole('button', { name: 'Delete' })
  await page.route('**/api/media/files', (route) => route.abort(), { times: 1 })
  await Promise.all([
    page.waitForEvent('requestfailed', {
      predicate: (r) => r.method() === 'DELETE',
    }),
    confirm.click(),
  ])
  await expect(confirm).toBeEnabled()
  await confirm.click()
  await expect(dialog).toHaveCount(0)
  await expect(page.getByRole('checkbox', { name: 'hero.svg' })).toHaveCount(0)
})

async function renameFile(page: Page, name: string, next: string) {
  await page.getByRole('button', { name: 'Actions for ' + name }).click()
  await page.getByRole('menuitem', { name: 'Rename' }).click()
  const rename = page.getByRole('dialog', { name: 'Rename file' })
  await rename.getByRole('textbox').fill(next)
  await rename.getByRole('button', { name: 'Rename' }).click()
  await expect(rename).toHaveCount(0)
}

test('reusing a renamed path does not select a different file', async ({
  page,
}) => {
  await page.goto('/github/pagescms/fixture/main/media/default')
  const check = (name: string) =>
    page.getByRole('checkbox', { name, exact: true })
  await check('parity-a.txt').click()
  await renameFile(page, 'parity-a.txt', 'original.txt')
  await expect(check('original.txt')).toBeChecked()
  await renameFile(page, 'parity-b.txt', 'parity-a.txt')
  await expect(check('parity-a.txt')).toBeVisible()
  await expect(check('parity-a.txt')).not.toBeChecked()
  await expect(check('original.txt')).toBeChecked()
})

test('cancelling a picker keeps confirmed file operations but discards draft choices', async ({
  page,
}) => {
  await page.goto('/github/pagescms/fixture/main/file/field-parity')
  const field = page.locator('[data-field-path="files"]')
  const select = field.getByRole('button', { name: 'Select', exact: true })
  await select.click()
  const dialog = page.getByRole('dialog', { name: 'Choose files' })
  await selectionAction(page, 'Clear selection')
  await dialog.getByRole('checkbox', { name: 'parity-a.txt' }).click()
  await dialog.getByRole('checkbox', { name: 'parity-b.txt' }).click()
  await dialog.getByRole('button', { name: 'Select', exact: true }).click()
  await select.click()
  await dialog.getByRole('checkbox', { name: 'parity-b.txt' }).click()
  await renameFile(page, 'parity-a.txt', 'changed.txt')
  await expect(
    dialog.getByRole('checkbox', { name: 'parity-b.txt' }),
  ).not.toBeChecked()
  await page.keyboard.press('Escape')
  await expect(field.getByText('changed.txt', { exact: true })).toBeVisible()
  await expect(field.getByText('parity-b.txt', { exact: true })).toBeVisible()
  await field
    .getByRole('button', { name: 'Replace public/images/changed.txt' })
    .click()
  await dialog.getByRole('button', { name: 'Actions for changed.txt' }).click()
  await page.getByRole('menuitem', { name: 'Delete' }).click()
  await page
    .getByRole('alertdialog')
    .getByRole('button', { name: 'Delete' })
    .click()
  await expect(
    dialog.getByRole('checkbox', { name: 'changed.txt' }),
  ).toHaveCount(0)
  await page.keyboard.press('Escape')
  await expect(field.getByText('changed.txt', { exact: true })).toHaveCount(0)
  await expect(field.getByText('parity-b.txt', { exact: true })).toBeVisible()
})
