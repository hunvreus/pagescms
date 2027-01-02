import { expect, test } from './test'

test.describe.configure({ mode: 'serial' })

test('a failed media load shows an error state and retries', async ({
  page,
}, testInfo) => {
  await page.route('**/api/media?**', (route) => route.abort('failed'))
  await page.goto('/github/pagescms/fixture/main/media/default')
  const error = page.getByRole('alert')
  await expect(
    error.getByText('Could not load media', { exact: true }),
  ).toBeVisible()
  await expect(
    page
      .locator('[data-slot="repository-page-header"]')
      .getByText('Media', { exact: true }),
  ).toBeVisible()
  await expect(
    page.locator('[data-slot="repository-page-header"] [data-slot="skeleton"]'),
  ).toHaveCount(0)
  const bounds = await error.boundingBox()
  expect(bounds!.height).toBeGreaterThan(500)
  await expect(error.locator('[data-slot="empty-icon"]')).toHaveCount(0)
  await expect(page.getByText('No media yet', { exact: true })).toHaveCount(0)
  await page.screenshot({ path: testInfo.outputPath('media-error.png') })
  await page.setViewportSize({ width: 390, height: 844 })
  const mobileBounds = await error.boundingBox()
  expect(mobileBounds!.height).toBeGreaterThan(500)
  await page.screenshot({ path: testInfo.outputPath('media-error-mobile.png') })
  await page.unroute('**/api/media?**')
  await page.getByRole('button', { name: 'Try again' }).click()
  await expect(page.getByText('hero.svg', { exact: true })).toBeVisible()
})

test('a failed media list load keeps the table and retries', async ({
  page,
}) => {
  await page.goto('/github/pagescms/fixture/main/media/default')
  await expect(page.getByText('hero.svg', { exact: true })).toBeVisible()
  await page.getByRole('radio', { name: 'List view' }).click()
  await page.route('**/api/media?**', (route) => route.abort('failed'))
  await page.getByRole('button', { name: 'Library', exact: true }).click()
  const table = page.locator('table').first()
  await expect(table.getByRole('alert')).toHaveText('Could not load media.')
  await expect(table.getByRole('columnheader', { name: 'Name' })).toBeVisible()
  await page.unroute('**/api/media?**')
  await table.getByRole('button', { name: 'Try again' }).click()
  await expect(page.getByText('nested.svg', { exact: true })).toBeVisible()
})

test('the image picker shows placeholders in dark mode and retries failed loads', async ({
  page,
}, testInfo) => {
  await page.addInitScript(() => localStorage.setItem('theme', 'dark'))
  await page.setViewportSize({ width: 390, height: 844 })
  await page.goto(
    '/github/pagescms/fixture/main/collection/posts/entry/content/posts/hello.md',
  )
  await page.locator('.ProseMirror').waitFor()
  await page.getByRole('radio', { name: 'Source', exact: true }).click()
  const source = page.getByRole('textbox', { name: 'Body source', exact: true })
  const original = await source.inputValue()
  await source.fill(`/\n\n${original}`)
  await page.getByRole('radio', { name: 'Editor', exact: true }).click()
  const editor = page.locator('.ProseMirror')
  await editor.locator('p').first().click()
  await editor.press(process.platform === 'darwin' ? 'Meta+ArrowRight' : 'End')
  await editor.pressSequentially('Image')
  let release!: () => void
  const pending = new Promise<void>((resolve) => {
    release = resolve
  })
  await page.route('**/api/media?**', async (route) => {
    await pending
    await route.abort('failed')
  })
  await page.getByRole('button', { name: 'Image', exact: true }).click()
  const picker = page.getByRole('dialog', { name: 'Choose an image' })
  await expect(picker).toBeVisible()
  await expect(page.locator('html')).toHaveCSS('color-scheme', 'dark')
  const placeholder = picker.locator('[data-slot="skeleton"]').first()
  await expect(placeholder).toBeVisible()
  const background = await picker.evaluate(
    (element) => getComputedStyle(element).backgroundColor,
  )
  const fill = await placeholder.evaluate(
    (element) => getComputedStyle(element).backgroundColor,
  )
  await page.screenshot({
    animations: 'disabled',
    path: testInfo.outputPath('media-picker-loading-mobile.png'),
  })
  await page.setViewportSize({ width: 1280, height: 820 })
  await page.screenshot({
    animations: 'disabled',
    path: testInfo.outputPath('media-picker-loading-desktop.png'),
  })
  await page.setViewportSize({ width: 390, height: 844 })
  release()
  expect(fill).not.toBe(background)
  // The dialog hides background controls from accessibility queries even when still visible.
  await expect(
    page.getByRole('button', {
      name: 'Image',
      exact: true,
      includeHidden: true,
    }),
  ).toBeHidden()
  const error = picker.getByRole('alert')
  await expect(
    error.getByText('Could not load media', { exact: true }),
  ).toBeVisible()
  const bounds = await error.boundingBox()
  expect(bounds!.height).toBeGreaterThan(250)
  await page.unroute('**/api/media?**')
  await picker.getByRole('button', { name: 'Try again' }).click()
  await expect(
    picker.getByRole('button', { name: /hero.svg/ }).first(),
  ).toBeVisible()
  await page.keyboard.press('Escape')
  await expect(picker).toBeHidden()
  await expect(editor.locator('p').first()).toHaveText('/Image')
})

test('keeps media page chrome stable and restores cached folders immediately', async ({
  page,
}) => {
  await page.goto('/github/pagescms/fixture/main/media/default')
  await expect(page.getByText('hero.svg', { exact: true })).toBeVisible({
    timeout: 10_000,
  })

  let releaseRequest = () => {}
  const requestGate = new Promise<void>((resolve) => {
    releaseRequest = resolve
  })
  let heldRequest = false
  await page.route('**/*', async (route) => {
    const request = route.request()
    if (
      !heldRequest &&
      request.resourceType() === 'fetch' &&
      (decodeURIComponent(request.url()).includes('Library') ||
        request.postData()?.includes('Library'))
    ) {
      heldRequest = true
      await requestGate
    }
    await route.continue()
  })

  await page.getByRole('button', { name: /Library/ }).click()
  await expect(page).toHaveURL(/path=public%2Fimages%2FLibrary/)

  const header = page.locator('[data-slot="repository-page-header"]')
  await expect(header.getByText('Library', { exact: true })).toBeVisible({
    timeout: 250,
  })
  await expect(header.getByRole('button', { name: 'New folder' })).toBeVisible()
  await expect(header.getByRole('button', { name: 'Upload' })).toBeVisible()

  await expect(page.locator('[data-slot="skeleton"]').first()).toBeVisible()
  await expect(page.getByText('No media yet', { exact: true })).toHaveCount(0)
  await expect(page.getByText('No media yet.', { exact: true })).toHaveCount(0)

  releaseRequest()
  await expect(page.getByText('nested.svg', { exact: true })).toBeVisible()
  await expect(page.getByText(/failed to fetch/i)).toHaveCount(0)
  await expect(page.getByRole('alert')).toHaveCount(0)
  await page.unroute('**/*')

  await header.getByRole('button', { name: 'Media' }).click()
  await expect(page.getByText('hero.svg', { exact: true })).toBeVisible({
    timeout: 1_000,
  })
})

test('shows media loading immediately after a sidebar click', async ({
  page,
}) => {
  await page.goto('/github/pagescms/fixture/main')
  let release = () => {}
  const gate = new Promise<void>((resolve) => {
    release = resolve
  })
  await page.route('**/api/media?**', async (route) => {
    await gate
    await route.continue().catch(() => {})
  })
  try {
    await page.getByRole('link', { name: 'Media', exact: true }).click()
    await expect(
      page.locator('[data-slot="skeleton"].aspect-video').first(),
    ).toBeVisible({ timeout: 500 })
    await expect(
      page.locator('[data-slot="repository-page-header"]').last(),
    ).toBeVisible()
  } finally {
    release()
    await page.unroute('**/api/media?**')
  }
})

test('centers gallery folder labels and remembers the media view after reload', async ({
  page,
}) => {
  await page.goto('/github/pagescms/fixture/main/media/default')
  const folder = page.getByRole('button', { name: 'Library', exact: true })
  await expect(folder).toBeVisible()
  const label = folder.getByText('Library', { exact: true })
  await expect(label).toHaveCSS('text-align', 'center')
  await expect(label).toHaveCSS('padding-left', '12px')
  await page.getByRole('radio', { name: 'List view' }).click()
  await page.reload()
  await expect(page.getByRole('radio', { name: 'List view' })).toBeChecked()
  await expect(page.getByRole('columnheader', { name: 'Name' })).toBeVisible()
  await page.getByRole('radio', { name: 'Grid view' }).click()
  await page.reload()
  await expect(page.getByRole('radio', { name: 'Grid view' })).toBeChecked()
})

test('media list file menus leave scrolling unlocked and restore keyboard focus', async ({
  page,
}) => {
  await page.goto('/github/pagescms/fixture/main/media/default')
  await page.getByRole('radio', { name: 'List view' }).click()
  const trigger = page
    .getByRole('table')
    .getByRole('button', { name: 'Actions for hero.svg' })
  for (const action of ['Rename', 'Move to…', 'Delete']) {
    await trigger.press('Enter')
    const item = page.getByRole('menuitem', { name: action })
    await expect(item).toBeVisible()
    await expect(page.locator('body')).not.toHaveAttribute('data-scroll-locked')
    await item.press('Enter')
    const dialog = page.getByRole(
      action === 'Delete' ? 'alertdialog' : 'dialog',
    )
    await expect(dialog).toBeVisible()
    await page.keyboard.press('Escape')
    await expect(dialog).toHaveCount(0)
    await expect(trigger).toBeFocused()
  }
})

test('supports the full-page media browsing and mutation workflow', async ({
  page,
}) => {
  test.setTimeout(60_000)
  await page.goto('/github/pagescms/fixture/main/media/default')

  await expect(page.getByRole('radio', { name: 'Grid view' })).toBeChecked()
  await expect(page.getByText('hero.svg', { exact: true })).toBeVisible()
  await expect(page.getByText('Library', { exact: true })).toBeVisible()
  await expect(page.getByRole('button', { name: /Library/ })).toHaveCSS(
    'cursor',
    'pointer',
  )
  await expect(
    page.locator('[data-media-path="public/images/hero.svg"]'),
  ).toHaveCSS('cursor', 'grab')

  await page.getByRole('radio', { name: 'List view' }).click()
  await expect(page.getByRole('columnheader', { name: 'Name' })).toBeVisible()
  await page.getByRole('radio', { name: 'Grid view' }).click()

  await page.getByRole('button', { name: /Library/ }).click()
  await expect(page).toHaveURL(/path=public%2Fimages%2FLibrary/)
  await expect(page.getByText('nested.svg', { exact: true })).toBeVisible()
  await page.getByRole('button', { name: 'Media' }).click()

  await page.getByRole('button', { name: 'New folder' }).click()
  const folderDialog = page.getByRole('dialog', { name: 'New folder' })
  await folderDialog.getByPlaceholder('Folder name').fill('Uploads')
  await folderDialog.getByRole('button', { name: 'Create folder' }).click()
  await expect(page.getByText('Uploads', { exact: true })).toBeVisible()
  await expect(folderDialog).toHaveCount(0)

  await page.locator('input[type="file"]').setInputFiles({
    name: 'uploaded.svg',
    mimeType: 'image/svg+xml',
    buffer: Buffer.from(
      '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1 1"/>',
    ),
  })
  await expect(page.getByText('uploaded.svg', { exact: true })).toBeVisible()

  await page.getByRole('button', { name: 'Actions for uploaded.svg' }).click()
  await page.getByRole('menuitem', { name: 'Rename' }).click()
  const renameDialog = page.getByRole('dialog', { name: 'Rename file' })
  await renameDialog.getByRole('textbox').fill('renamed.svg')
  await renameDialog.getByRole('button', { name: 'Rename' }).click()
  await expect(page.getByText('renamed.svg', { exact: true })).toBeVisible()
  await expect(page.getByText('uploaded.svg', { exact: true })).toHaveCount(0)

  await expect(
    page.getByRole('button', { name: 'Actions for renamed.svg' }),
  ).toBeFocused()

  const source = page.locator('[data-media-path="public/images/renamed.svg"]')
  const destination = page.locator('[data-media-path="public/images/Uploads"]')
  await expect(source).toHaveCSS('cursor', 'grab')
  const sourceBox = await source.boundingBox()
  const destinationBox = await destination.boundingBox()
  expect(sourceBox).not.toBeNull()
  expect(destinationBox).not.toBeNull()
  await source.hover()
  await page.mouse.down()
  await page.mouse.move(
    sourceBox!.x + sourceBox!.width / 2 + 12,
    sourceBox!.y + sourceBox!.height / 2,
    { steps: 2 },
  )
  await expect(source).toHaveAttribute('data-dragging', 'true')
  await page.mouse.move(
    destinationBox!.x + destinationBox!.width / 2,
    destinationBox!.y + destinationBox!.height / 2,
    { steps: 12 },
  )
  await expect(page.locator('[data-media-drag-overlay]')).toBeVisible()
  const sourceBoxWhileDragging = await source.boundingBox()
  expect(sourceBoxWhileDragging).toEqual(sourceBox)
  await expect(source).toHaveCSS('opacity', '1')
  await expect(destination).toHaveAttribute('data-drop-active', 'true')
  await expect(page.locator('[data-media-upload-overlay]')).toHaveCount(0)
  await page.mouse.up()
  await expect(page.getByText('renamed.svg', { exact: true })).toHaveCount(0)
  await expect(
    page.getByRole('button', { name: 'Upload', exact: true }),
  ).toBeEnabled()

  // dnd-kit briefly suppresses clicks after dropping a pointer drag.
  await expect(async () => {
    await page.getByRole('button', { name: /Uploads/ }).click()
    await expect(page).toHaveURL(/path=public%2Fimages%2FUploads/, {
      timeout: 250,
    })
  }).toPass({ timeout: 5_000 })
  await expect(page.getByText('renamed.svg', { exact: true })).toBeVisible()
  await page.getByRole('button', { name: 'Actions for renamed.svg' }).click()
  await page.getByRole('menuitem', { name: 'Delete' }).click()
  const deleteDialog = page.getByRole('alertdialog')
  await deleteDialog.getByRole('button', { name: 'Delete' }).click()
  await expect(page.getByText('renamed.svg', { exact: true })).toHaveCount(0)
  await expect(page.getByText('No media yet', { exact: true })).toBeVisible()
  const illustration = page.locator('[data-slot="empty-icon"]')
  await expect(illustration).toBeVisible()
  await expect(illustration).toHaveAttribute('aria-hidden', 'true')
  await expect(
    page.getByRole('region', { name: 'Media', exact: true }),
  ).toBeFocused()

  await page.getByRole('textbox', { name: 'Search media…' }).fill('absent')
  await expect(
    page.getByText('No matching media', { exact: true }),
  ).toBeVisible()
  await expect(illustration).toHaveCount(0)
  await page.getByRole('button', { name: 'Clear search' }).click()
  await expect(illustration).toBeVisible()
})

test('keeps the file in place when a destination cannot load and lets the user retry', async ({
  page,
}) => {
  await page.goto('/github/pagescms/fixture/main/media/default')
  await page.getByRole('button', { name: 'Actions for hero.svg' }).click()
  await page.getByRole('menuitem', { name: 'Move to…' }).click()
  const dialog = page.getByRole('dialog', { name: 'Move hero.svg' })
  const reads = '**/api/media?**'
  await page.route(reads, (route) => route.abort())
  await dialog.getByRole('treeitem', { name: 'Library' }).click()
  await expect(dialog.getByRole('alert')).toHaveText('Could not load media.')
  await expect(
    dialog.getByRole('button', { name: 'Move', exact: true }),
  ).toBeDisabled()
  await page.unroute(reads)
  await dialog.getByRole('button', { name: 'Try again' }).click()
  await expect(
    dialog.getByRole('button', { name: 'Move', exact: true }),
  ).toBeEnabled()
  await dialog.getByRole('treeitem', { name: 'Media', exact: true }).click()
  await expect(
    dialog.getByRole('button', { name: 'Move', exact: true }),
  ).toBeDisabled()
  await page.keyboard.press('Escape')
  await expect(
    page.getByRole('button', { name: 'Actions for hero.svg' }),
  ).toBeFocused()
})

test('expands nested destinations in place and moves into a selected subfolder', async ({
  page,
}) => {
  await page.goto('/github/pagescms/fixture/main/media/default')
  await page.getByRole('button', { name: 'Library', exact: true }).click()
  await page.getByRole('button', { name: 'New folder' }).click()
  const create = page.getByRole('dialog', { name: 'New folder' })
  await create.getByPlaceholder('Folder name').fill('Archive')
  await create.getByRole('button', { name: 'Create folder' }).click()
  await expect(create).toHaveCount(0)
  await page.getByRole('button', { name: 'Media', exact: true }).click()
  await page.getByRole('button', { name: 'Actions for hero.svg' }).click()
  await page.getByRole('menuitem', { name: 'Move to…' }).click()
  const tree = page.getByRole('tree')
  const library = tree.getByRole('treeitem', { name: 'Library', exact: true })
  const archive = tree.getByRole('treeitem', { name: 'Archive', exact: true })
  await expect(archive).toHaveCount(0)
  await library.locator('[data-disclosure]').click()
  await expect(archive).toHaveAttribute('aria-level', '3')
  await expect(tree.getByRole('treeitem', { name: 'Media' })).toHaveAttribute(
    'aria-selected',
    'true',
  )
  await library.locator('[data-disclosure]').click()
  await expect(archive).toHaveCount(0)
  await tree.press('ArrowRight')
  await tree.press('ArrowRight')
  await tree.press('Enter')
  await expect(archive).toHaveAttribute('aria-selected', 'true')
  await library.locator('[data-disclosure]').click()
  await expect(
    page.getByRole('button', { name: 'Move', exact: true }),
  ).toBeDisabled()
  await library.locator('[data-disclosure]').click()
  await archive.click()
  await page.getByRole('button', { name: 'Move', exact: true }).click()
  await expect(tree).toHaveCount(0)
  await page.getByRole('button', { name: 'Library', exact: true }).click()
  await page.getByRole('button', { name: 'Archive', exact: true }).click()
  await expect(
    page.getByRole('button', { name: 'Actions for hero.svg' }),
  ).toBeVisible()
  await page.getByRole('button', { name: 'Actions for hero.svg' }).click()
  await page.getByRole('menuitem', { name: 'Move to…' }).click()
  await expect(archive).toHaveAttribute('aria-selected', 'true')
  await expect(library).toHaveAttribute('aria-expanded', 'true')
})

for (const view of ['Grid', 'List']) {
  test(`moves a file by menu and breadcrumb in ${view} view`, async ({
    page,
  }, testInfo) => {
    if (view === 'Grid') await page.setViewportSize({ width: 390, height: 844 })
    await page.goto('/github/pagescms/fixture/main/media/default')
    await page.getByRole('radio', { name: view + ' view' }).click()
    if (view === 'List')
      await expect(
        page.getByRole('columnheader', { name: 'Name' }),
      ).toBeVisible()
    const destinations: string[] = []
    page.on('request', (request) => {
      if (
        request.method() === 'PATCH' &&
        new URL(request.url()).pathname === '/api/media/files/path'
      )
        destinations.push(request.postDataJSON().destination)
    })

    await page
      .getByRole('button', { name: 'Actions for hero.svg' })
      .press('Enter')
    await page.getByRole('menuitem', { name: 'Move to…' }).press('Enter')
    const dialog = page.getByRole('dialog', { name: 'Move hero.svg' })
    const submit = dialog.getByRole('button', { name: 'Move', exact: true })
    await expect(submit).toBeDisabled()
    const tree = dialog.getByRole('tree')
    await tree.press('ArrowDown')
    await tree.press('Enter')
    await expect(
      tree.getByRole('treeitem', { name: 'Library' }),
    ).toHaveAttribute('aria-selected', 'true')
    await expect(submit).toBeEnabled()
    const cancel = dialog.getByRole('button', { name: 'Cancel', exact: true })
    const cancelBox = (await cancel.boundingBox())!
    const moveBox = (await submit.boundingBox())!
    if (view === 'Grid') expect(moveBox.y).toBeLessThan(cancelBox.y)
    else expect(cancelBox.x).toBeLessThan(moveBox.x)
    await dialog.screenshot({ path: testInfo.outputPath('move-picker.png') })
    await submit.press('Enter')
    await expect(dialog).toHaveCount(0)
    await expect(
      page.locator('[data-media-path="public/images/hero.svg"]'),
    ).toHaveCount(0)
    await page.getByRole('button', { name: 'Library', exact: true }).click()
    const file = page.locator(
      '[data-media-path="public/images/Library/hero.svg"]',
    )
    const trail = page.locator('[data-slot="repository-page-header"] nav')
    for (const target of [
      trail.getByText('Library', { exact: true }),
      trail.getByRole('button', { name: 'Media' }),
    ]) {
      await file.scrollIntoViewIfNeeded()
      const box = (await file.boundingBox())!
      const label =
        view === 'List'
          ? (await file.locator('[data-media-drag-label]').boundingBox())!
          : box
      const isRoot = (await target.getAttribute('aria-label')) === 'Media'
      const startX =
        view === 'List' && isRoot
          ? box.x + box.width / 2
          : label.x + label.width * 0.7
      const startY = label.y + label.height * 0.4
      await page.mouse.move(startX, startY)
      await page.mouse.down()
      await page.mouse.move(startX + 12, startY, { steps: 2 })
      const preview = page.locator('[data-media-drag-overlay]')
      await expect(preview).toBeVisible()
      // Move again after the activation threshold so both axes have a known delta.
      await page.mouse.move(startX + 24, startY - 7)
      const bounds = (await preview.boundingBox())!
      if (view === 'List') {
        await expect(preview).toHaveText('hero.svg')
        await expect(preview.locator('img')).toHaveCount(1)
        await expect(preview.locator('[aria-haspopup="menu"]')).toHaveCount(0)
        expect(bounds.width).toBeCloseTo(label.width, 0)
        expect(bounds.height).toBeCloseTo(label.height, 0)
        const expectedLeft = isRoot ? startX - label.width / 2 : label.x
        expect(Math.abs(bounds.x - (expectedLeft + 24))).toBeLessThan(2)
        expect(Math.abs(bounds.y - (label.y - 7))).toBeLessThan(2)
      } else {
        expect(bounds.width).toBeCloseTo(box.width, 0)
        expect(bounds.height).toBeCloseTo(box.height, 0)
        expect(Math.abs(bounds.x - (box.x + 24))).toBeLessThan(2)
        expect(Math.abs(bounds.y - (box.y - 7))).toBeLessThan(2)
      }
      await expect(preview).toHaveCSS('background-color', 'rgba(0, 0, 0, 0)')
      const dest = (await target.boundingBox())!
      await page.mouse.move(dest.x + dest.width / 2, dest.y + dest.height / 2, {
        steps: 8,
      })
      if (isRoot) {
        await expect(target.locator('[data-drop-active]')).toBeVisible()
        await expect(page.locator('[data-media-upload-overlay]')).toHaveCount(0)
        await page.screenshot({ path: testInfo.outputPath('drag-preview.png') })
      }
      await page.mouse.up()
      await expect(preview).toHaveCount(0)
      if (!isRoot) {
        await expect(file).toBeVisible()
        expect(destinations).toEqual(['public/images/Library'])
      }
    }
    await expect(file).toHaveCount(0)
    await expect(page).toHaveURL(/path=public%2Fimages%2FLibrary/)
    expect(destinations).toEqual(['public/images/Library', 'public/images'])
    await expect(async () => {
      await trail.getByRole('button', { name: 'Media' }).click()
      await expect(
        page.getByRole('button', { name: 'Actions for hero.svg' }),
      ).toBeVisible({ timeout: 500 })
    }).toPass()
  })
}

test('uses the same media browser inside the rich-text image picker', async ({
  page,
}) => {
  await page.goto(
    '/github/pagescms/fixture/main/collection/posts/entry/content/posts/hello.md',
  )

  await page.locator('.ProseMirror').waitFor()
  await page.getByRole('radio', { name: 'Source', exact: true }).click()
  const source = page.getByRole('textbox', { name: 'Body source', exact: true })
  const originalSource = await source.inputValue()
  await source.fill(`/\n\n${originalSource}`)
  await page.getByRole('radio', { name: 'Editor', exact: true }).click()
  const body = page.locator('.ProseMirror')
  await body.locator('p').first().click()
  await body.press(process.platform === 'darwin' ? 'Meta+ArrowRight' : 'End')
  await body.pressSequentially('Image')
  await page.getByRole('button', { name: 'Image', exact: true }).click()

  const picker = page.getByRole('dialog', { name: 'Choose an image' })
  await expect(picker).toBeVisible()
  await expect(
    page.getByRole('button', { name: 'Image', exact: true }),
  ).toHaveCount(0)
  const header = picker.locator('[data-slot="repository-page-header"]')
  await expect(header).toHaveCSS('background-color', 'rgba(0, 0, 0, 0)')
  await expect(header.locator('..')).toHaveCSS(
    'background-color',
    'rgba(0, 0, 0, 0)',
  )
  await expect(header.getByRole('navigation')).toHaveCount(0)
  const desktopSize = page.viewportSize()!
  await page.setViewportSize({ width: 320, height: 700 })
  const upload = header.getByRole('button', { name: 'Upload' })
  const search = picker.getByRole('textbox', { name: 'Search media…' })
  await expect(upload).toBeVisible()
  await expect(search).toBeVisible()
  // Wait for the open dialog to reflow after switching to the mobile viewport.
  await expect(async () => {
    expect((await search.boundingBox())!.y).toBeGreaterThan(
      (await upload.boundingBox())!.y,
    )
    expect(
      await picker.evaluate((el) => el.scrollWidth <= el.clientWidth),
    ).toBe(true)
  }).toPass({ timeout: 5000 })
  await page.setViewportSize(desktopSize)
  await expect(picker).toHaveCSS('overflow', 'hidden')
  await expect(
    picker.locator('[data-slot="scroll-area-viewport"]'),
  ).toBeVisible()
  await expect(picker.getByRole('radio', { name: 'Grid view' })).toBeChecked()
  const viewport = picker.locator('[data-slot="scroll-area-viewport"]')
  const transfer = await page.evaluateHandle(() => {
    const data = new DataTransfer()
    data.items.add(new File(['image'], 'external.png'))
    return data
  })
  await viewport.dispatchEvent('dragenter', { dataTransfer: transfer })
  const overlay = picker.locator('[data-media-upload-overlay]')
  await expect(overlay.getByRole('status')).toHaveText(
    'Drop files into “Media”',
  )
  const pickerBounds = (await viewport.boundingBox())!
  const overlayBounds = (await overlay.boundingBox())!
  expect(overlayBounds.y).toBeCloseTo(pickerBounds.y + 8, 0)
  expect(overlayBounds.height).toBeCloseTo(pickerBounds.height - 16, 0)
  await viewport.dispatchEvent('dragleave', { dataTransfer: transfer })
  await expect(overlay).toHaveCount(0)
  await picker.locator('input[type="file"]').setInputFiles({
    name: 'unsupported.txt',
    mimeType: 'text/plain',
    buffer: Buffer.from('text'),
  })
  const error = page.locator('[data-sonner-toast][data-type="error"]').filter({
    hasText: 'unsupported.txt',
  })
  await expect(error).toBeVisible()
  await expect(error.locator('[data-close-button]')).toHaveCount(0)
  await expect(error).toHaveCount(0, { timeout: 8000 })
  const fileActions = picker.getByRole('button', {
    name: 'Actions for hero.svg',
  })
  await fileActions.press('Enter')
  await page.getByRole('menuitem', { name: 'Rename' }).press('Enter')
  const rename = page.getByRole('dialog', { name: 'Rename file' })
  await expect(rename.getByRole('textbox', { name: 'Filename' })).toBeFocused()
  await page.keyboard.press('Escape')
  await expect(fileActions).toBeFocused()
  await picker.getByRole('button', { name: /Library/ }).click()
  await expect(picker.getByText('Library', { exact: true })).toBeVisible()
  const home = header.getByRole('button', { name: 'Media', exact: true })
  const folderName = header.locator('[aria-current="page"]')
  await expect(folderName).toHaveCSS('font-size', '14px')
  await expect(folderName).toHaveCSS('font-weight', '400')
  await expect(home.locator('svg')).toBeVisible()
  await picker.getByRole('radio', { name: 'List view' }).click()
  const table = picker.locator('[data-slot="table-container"]')
  await expect(table).toBeVisible()
  const tableBox = (await table.boundingBox())!
  const toolbarBox = (await header.boundingBox())!
  const titleBox = (await picker.getByRole('heading').boundingBox())!
  expect(tableBox.x).toBeCloseTo(titleBox.x, 0)
  expect(tableBox.x).toBeCloseTo(toolbarBox.x, 0)
  expect(tableBox.width).toBeCloseTo(toolbarBox.width, 0)
  expect(tableBox.y - toolbarBox.y - toolbarBox.height).toBeCloseTo(8, 0)
  await home.click()
  await expect(header.getByRole('navigation')).toHaveCount(0)
  await picker
    .getByRole('button', { name: /hero.svg/ })
    .first()
    .click()
  await expect(picker).toBeVisible()
  await expect(
    picker.getByRole('checkbox', { name: 'hero.svg', exact: true }),
  ).toBeChecked()
  await expect(
    header.getByRole('checkbox', { name: 'Select page' }),
  ).toHaveCount(0)
  await expect(header.getByText('1 selected', { exact: true })).toBeVisible()
  const confirm = picker.getByRole('button', { name: 'Select', exact: true })
  await expect(confirm).toBeEnabled()
  await confirm.click()
  await expect(picker).toHaveCount(0)
  await expect(body.locator('img')).toHaveCount(1)
})

test('resolves mixed upload collisions in order and preserves the approved revision', async ({
  page,
}) => {
  await page.goto('/github/pagescms/fixture/main/media/default')
  await expect(page.getByText('hero.svg', { exact: true })).toBeVisible()
  const writes: Array<{ filename: string; expectedVersion?: string }> = []
  page.on('request', (request) => {
    if (
      request.method() === 'POST' &&
      new URL(request.url()).pathname === '/api/media/files'
    )
      writes.push(request.postDataJSON())
  })
  const file = (name: string) => ({
    name,
    mimeType: 'image/svg+xml',
    buffer: Buffer.from('<svg xmlns="http://www.w3.org/2000/svg"/>'),
  })
  const input = page.locator('input[type="file"]')
  await input.setInputFiles(
    ['before.svg', 'hero.svg', 'hero.svg', 'hero.svg'].map(file),
  )
  const dialog = page.getByRole('dialog', { name: '“hero.svg” already exists' })
  await expect(dialog).toBeVisible()
  expect(writes.map((w) => w.filename)).toEqual(['before.svg'])
  await dialog.getByRole('button', { name: 'Skip', exact: true }).click()
  await dialog.getByRole('checkbox', { name: 'Apply to All' }).check()
  await dialog.getByRole('button', { name: 'Keep Both' }).click()
  await expect(page.getByText('hero-2.svg', { exact: true })).toBeVisible()
  await input.setInputFiles(file('hero.svg'))
  await expect(dialog.getByRole('checkbox')).toHaveCount(0)
  await dialog.getByRole('button', { name: 'Replace' }).click()
  await expect.poll(() => writes.at(-1)?.expectedVersion).toBeTruthy()
  await expect(page.getByText('1 file uploaded', { exact: true })).toBeVisible()
})

test('an upload-only role can skip or stop a conflict without replacing the file', async ({
  page,
}) => {
  await page.route('**/api/media?**', async (route) => {
    const response = await route.fetch()
    const body = await response.json()
    body.media.capabilities.replace = false
    await route.fulfill({ response, json: body })
  })
  await page.goto('/github/pagescms/fixture/main/media/default')
  await expect(page.getByText('hero.svg', { exact: true })).toBeVisible()
  const writes: string[] = []
  page.on('request', (request) => {
    if (
      request.method() === 'POST' &&
      new URL(request.url()).pathname === '/api/media/files'
    )
      writes.push(request.postDataJSON().filename)
  })
  await page.locator('input[type="file"]').setInputFiles(
    ['saved-first.svg', 'hero.svg', 'after-stop.svg'].map((name) => ({
      name,
      mimeType: 'image/svg+xml',
      buffer: Buffer.from('<svg/>'),
    })),
  )
  const dialog = page.getByRole('dialog', { name: '“hero.svg” already exists' })
  await expect(dialog).toBeVisible()
  await expect(dialog.getByRole('button', { name: 'Replace' })).toHaveCount(0)
  await expect(dialog.getByRole('checkbox')).toHaveCount(0)
  await dialog.getByRole('button', { name: 'Stop' }).click()
  await expect(page.getByText('1 file uploaded', { exact: true })).toBeVisible()
  // The upload can trigger a background listing refresh. Drain the mock
  // before Playwright tears down its request context.
  await page.unrouteAll({ behavior: 'wait' })
  expect(writes).toEqual(['saved-first.svg'])
})

for (const gesture of ['paste', 'drop'] as const) {
  test(`a rich-text ${gesture} handles all image conflicts as one batch`, async ({
    page,
  }) => {
    await page.goto(
      '/github/pagescms/fixture/main/collection/posts/entry/content/posts/hello.md',
    )
    const editor = page.getByRole('textbox', { name: 'Body', exact: true })
    await editor.click()
    const first = `before-${gesture}.svg`
    const last = `after-${gesture}.svg`
    const attempts: string[] = []
    page.on('request', (request) => {
      if (
        new URL(request.url()).pathname === '/api/media/uploads' &&
        request.method() === 'POST'
      )
        attempts.push(request.postDataJSON().filename)
    })
    await editor.evaluate(
      (element, { gesture: eventType, names }) => {
        const data = new DataTransfer()
        for (const name of names)
          data.items.add(
            new File(['<svg xmlns="http://www.w3.org/2000/svg"/>'], name, {
              type: 'image/svg+xml',
            }),
          )
        const rect = element.getBoundingClientRect()
        const event =
          eventType === 'paste'
            ? new ClipboardEvent('paste', {
                bubbles: true,
                cancelable: true,
                clipboardData: data,
              })
            : new DragEvent('drop', {
                bubbles: true,
                cancelable: true,
                dataTransfer: data,
                clientX: rect.left + 8,
                clientY: rect.top + 8,
              })
        element.dispatchEvent(event)
      },
      { gesture, names: [first, 'hero.svg', 'hero.svg', last] },
    )
    const dialog = page.getByRole('dialog', {
      name: '“hero.svg” already exists',
    })
    const all = dialog.getByRole('checkbox', { name: 'Apply to All' })
    await expect(all).toBeVisible()
    if (gesture === 'paste') {
      await dialog.getByRole('button', { name: 'Skip', exact: true }).click()
      await expect(all).toHaveCount(0)
      await dialog.getByRole('button', { name: 'Stop', exact: true }).click()
    } else {
      await all.check()
      await dialog.getByRole('button', { name: 'Skip', exact: true }).click()
    }
    await expect(dialog).toHaveCount(0)
    await expect(editor.locator(`img[alt="${first}"]`)).toBeVisible()
    await expect(editor.locator('img[alt="hero.svg"]')).toHaveCount(0)
    await expect(editor.locator('img[src^="blob:"]')).toHaveCount(0)
    await page.getByRole('radio', { name: 'Source', exact: true }).click()
    const source = page.getByRole('textbox', {
      name: 'Body source',
      exact: true,
    })
    await expect(source).toContainText(first)
    await expect(source).not.toContainText('hero.svg')
    if (gesture === 'paste') {
      expect(attempts).not.toContain(last)
      await expect(source).not.toContainText(last)
    } else {
      expect(attempts).toContain(last)
      await expect(source).toContainText(last)
    }
  })
}

for (const view of ['List', 'Grid']) {
  test(`desktop upload overlay stays inside the visible pane in ${view} view`, async ({
    page,
  }) => {
    await page.goto(
      '/github/pagescms/fixture/main/media/default?path=public%2Fimages%2Fpagination-test',
    )
    await page.getByRole('radio', { name: `${view} view` }).click()
    await expect(
      page.getByRole('button', { name: 'Next', exact: true }),
    ).toBeEnabled()
    const pane = page
      .locator('section')
      .filter({ has: page.getByRole('region', { name: 'Media', exact: true }) })
      .last()
    const dataTransfer = await page.evaluateHandle(() => {
      const data = new DataTransfer()
      data.items.add(new File(['external'], 'upload.txt'))
      return data
    })
    await pane.dispatchEvent('dragenter', { dataTransfer })
    const overlay = pane.locator('[data-media-upload-overlay]')
    const message = overlay.getByRole('status')
    await expect(message).toHaveText('Drop files into “pagination-test”')
    const header = page.locator('[data-slot="repository-page-header"]')
    for (const offset of [0, 500]) {
      await page.evaluate((y) => window.scrollTo(0, y), offset)
      await expect.poll(() => page.evaluate(() => window.scrollY)).toBe(offset)
      const box = (await overlay.boundingBox())!
      const label = (await message.boundingBox())!
      const toolbar = (await header.boundingBox())!
      expect(box.y).toBeCloseTo(toolbar.y + toolbar.height + 8, 0)
      expect(box.y + box.height).toBeCloseTo(page.viewportSize()!.height - 8, 0)
      expect(box.x).toBeCloseTo(toolbar.x + 8, 0)
      expect(label.y + label.height / 2).toBeCloseTo(box.y + box.height / 2, 0)
    }
    await pane.dispatchEvent('dragleave', { dataTransfer })
    await expect(overlay).toHaveCount(0)
  })
}

test('Cancel keeps confirmed uploads, finishes the active write and skips the rest', async ({
  page,
}) => {
  await page.goto('/github/pagescms/fixture/main/media/default')
  await expect(page.getByText('hero.svg', { exact: true })).toBeVisible()
  const attempts: string[] = []
  let resume!: () => void
  const hold = new Promise<void>((resolve) => {
    resume = resolve
  })
  await page.route('**/api/media/uploads', async (route) => {
    if (route.request().method() === 'POST') {
      attempts.push(route.request().postDataJSON().filename)
      if (attempts.length === 2) await hold
    }
    await route.continue()
  })
  const names = [
    '01-exterior.svg',
    '02-garden.svg',
    '03-kitchen.svg',
    '04-bedroom.svg',
  ]
  await page.locator('input[type="file"]').setInputFiles(
    names.map((name) => ({
      name,
      mimeType: 'image/svg+xml',
      buffer: Buffer.from('<svg xmlns="http://www.w3.org/2000/svg"/>'),
    })),
  )
  const cancel = page.getByRole('button', { name: 'Cancel', exact: true })
  try {
    await expect.poll(() => attempts.length).toBe(2)
    await expect(page.getByText('Uploading 2 of 4 files…')).toBeVisible()
    await cancel.click()
    await expect(cancel).toHaveCount(0)
    await expect(page.getByRole('alertdialog')).toHaveCount(0)
    await expect(page.getByText(names[2], { exact: true })).toHaveCount(0)
  } finally {
    resume()
  }
  await expect(
    page.getByText('2 of 4 files uploaded', { exact: true }),
  ).toBeVisible()
  expect(attempts).toEqual(names.slice(0, 2))
  await expect(cancel).toHaveCount(0)
  for (const name of names.slice(0, 2))
    await expect(page.getByText(name, { exact: true })).toBeVisible()
  await expect(
    page.getByRole('button', { name: 'Upload', exact: true }),
  ).toBeEnabled()
})
