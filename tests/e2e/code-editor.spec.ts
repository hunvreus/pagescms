import { expect, test } from './test'
import { configuration } from './github-fixture.server'

test('raw files use the same CodeMirror editor and persist source exactly', async ({
  page,
}) => {
  await page.goto('/github/pagescms/fixture/main/file/raw-code')
  await page.waitForLoadState('networkidle')
  await page.getByRole('button', { name: 'Entry actions' }).click()
  const menu = page.getByRole('menu')
  await expect(menu.getByRole('menuitem', { name: 'Rename' })).toHaveCount(0)
  await expect(menu.getByRole('menuitem', { name: 'Delete' })).toBeVisible()
  const github = menu.getByRole('menuitem', { name: 'View on GitHub' })
  await expect(github).toBeVisible()
  expect(
    await github.evaluate((element) => getComputedStyle(element).whiteSpace),
  ).toBe('nowrap')
  await page.keyboard.press('Escape')
  const editor = page.getByRole('textbox', { name: 'Entry source' })
  await expect(page.getByText('Source editor', { exact: true })).toHaveCount(0)
  await expect(editor).toHaveClass(/cm-content/)
  await expect(editor).toContainText('const original: number = 42')
  await editor.fill('const changed: number = 123\n')
  await page.getByRole('button', { name: 'Save', exact: true }).click()
  await expect(
    page.getByRole('button', { name: 'Save', exact: true }),
  ).not.toHaveAttribute('aria-busy', 'true')
  await expect(
    page.getByRole('button', { name: 'Save', exact: true }),
  ).toBeDisabled()
  await page.reload()
  await expect(editor).toContainText('const changed: number = 123')
})

test('code fields use CodeMirror, preserve edits and undo, and respect readonly', async ({
  page,
}) => {
  await page.goto('/github/pagescms/fixture/main/file/code')
  const editor = page.getByRole('textbox', { name: 'Script', exact: true })
  await expect(editor).toContainText('const answer: number = 42')
  await expect
    .poll(() => editor.locator('.cm-line span').count())
    .toBeGreaterThan(0)
  expect(
    await editor
      .locator('.cm-line span')
      .evaluateAll(
        (spans) =>
          new Set(spans.map((span) => getComputedStyle(span).color)).size,
      ),
  ).toBeGreaterThan(1)
  await expect(editor).toHaveClass(/cm-content/)
  await expect(editor).toHaveAttribute('contenteditable', 'true')
  await expect(page.locator('.cm-gutters')).toHaveCount(0)
  const locked = page.getByRole('textbox', { name: 'Locked code', exact: true })
  await expect(locked).toHaveAttribute('contenteditable', 'false')
  await expect(
    page.locator('.pagescms-code-editor').filter({ has: locked }),
  ).toHaveCSS('opacity', '0.5')
  await editor.fill('const answer: number = 123')
  await editor.press('End')
  await editor.press('Enter')
  await editor.press('a')
  await expect(editor).toContainText('a')
  await editor.press('ControlOrMeta+z')
  await expect(editor).toHaveText('const answer: number = 123\n')
  await page.getByRole('button', { name: 'Save', exact: true }).click()
  await expect(
    page.getByRole('button', { name: 'Save', exact: true }),
  ).toBeDisabled()
  await expect(
    page.getByRole('button', { name: 'Save', exact: true }),
  ).toHaveAttribute('aria-busy', 'false')
  await page.reload()
  await expect(editor).toContainText('const answer: number = 123')
  await expect(locked).toContainText('{"locked":true}')
})

for (const colorScheme of ['light', 'dark'] as const) {
  test(`multiline field surfaces match the standard input in ${colorScheme} mode`, async ({
    page,
  }) => {
    await page.emulateMedia({ colorScheme })
    const surface = (element: Element) => {
      const { backgroundColor, borderRadius } = getComputedStyle(element)
      return { backgroundColor, borderRadius }
    }
    await page.goto('/github/pagescms/fixture/main/file/code')
    const code = page.locator('.pagescms-code-editor').filter({
      has: page.getByRole('textbox', { name: 'Script', exact: true }),
    })
    await expect(code).toBeVisible()
    const codeStyle = await code.evaluate(surface)
    await page.goto(
      '/github/pagescms/fixture/main/collection/posts/entry/content/posts/hello.md',
    )
    const title = page.getByRole('textbox', { name: 'Title', exact: true })
    const body = page.getByRole('textbox', { name: 'Body', exact: true })
    await expect(body).toBeVisible()
    expect(
      await page
        .locator('html')
        .evaluate((el) => el.classList.contains('dark')),
    ).toBe(colorScheme === 'dark')
    const standard = await title.evaluate(surface)
    expect(codeStyle).toEqual(standard)
    expect(await body.evaluate(surface)).toEqual(standard)
    await page.getByRole('radio', { name: 'Source', exact: true }).click()
    const textarea = page.getByRole('textbox', {
      name: 'Body source',
      exact: true,
    })
    expect(await textarea.evaluate(surface)).toEqual(standard)
  })
}

test('configuration shows YAML diagnostics and blocks invalid saves', async ({
  page,
}) => {
  test.setTimeout(60_000)
  await page.goto(
    '/github/pagescms/fixture/main/configuration?edit=configuration',
  )
  await page.waitForLoadState('networkidle')
  const editor = page.getByRole('textbox', { name: 'Configuration' })
  await expect(editor).toContainText('content:')
  await expect
    .poll(() => editor.locator('.cm-line span').count())
    .toBeGreaterThan(0)
  expect(
    await editor
      .locator('.cm-line span')
      .evaluateAll(
        (spans) =>
          new Set(spans.map((span) => getComputedStyle(span).color)).size,
      ),
  ).toBeGreaterThan(1)
  async function replace(value: string) {
    await editor.press('ControlOrMeta+a')
    await page.keyboard.type(value)
  }
  await replace('content: [')
  await editor.press('Delete')
  await expect(
    page.getByRole('button', { name: 'Save', exact: true }),
  ).toBeDisabled()
  await editor.press('ControlOrMeta+Shift+KeyM')
  await expect(page.locator('.cm-panel-lint')).toContainText(
    'unexpected end of the stream within a flow collection',
  )
  await page.locator('.cm-panel-lint button[name=close]').click()
  await expect(page.locator('.cm-gutters')).toHaveCount(0)
  await replace('media: *missing')
  await expect(page.locator('.cm-lintRange-error')).toHaveText('*missing')
  await expect(
    page.getByRole('button', { name: 'Save', exact: true }),
  ).toBeDisabled()
  await page.locator('.cm-lintRange-error').hover()
  await expect(page.locator('.cm-diagnostic-error')).toContainText(
    'must reference an earlier anchor',
  )
  await replace('content: false')
  await expect(page.locator('.cm-lintRange-error').first()).toBeVisible()
  await page.locator('.cm-lintRange-error').first().hover()
  await expect(page.locator('.cm-diagnostic-error')).toContainText('array')
  await replace('settings:\n  surprise: true')
  await expect(page.locator('.cm-lintRange-error')).toHaveCount(0)
  await expect(page.locator('.cm-lintRange-warning')).toHaveText('surprise')
  await page.evaluate(() => document.documentElement.classList.toggle('dark'))
  await expect(page.locator('.cm-lintRange-warning')).toHaveText('surprise')
  await page.locator('.cm-lintRange-warning').hover()
  await expect(page.locator('.cm-diagnostic-warning')).toContainText(
    "Property 'surprise' isn't valid and will be ignored.",
  )
  await page.getByRole('button', { name: 'Save', exact: true }).click()
  await expect(
    page.getByRole('button', { name: 'Save', exact: true }),
  ).toBeDisabled()
  await expect(
    page.getByRole('button', { name: 'Save', exact: true }),
  ).toHaveAttribute('aria-busy', 'false')
  await page.reload()
  await expect(editor).toHaveAttribute('contenteditable', 'true')
  await expect(editor).toContainText('surprise: true')
  await expect(page.locator('.cm-lintRange-warning')).toHaveText('surprise')
  const legacy = `media: /public/images/
components:
  seo:
    fields: [{ name: title, type: string }]
content:
  - name: posts
    type: collection
    path: /posts/
    fields:
      - { name: seo, type: object, component: seo }
`
  await editor.fill(legacy)
  await expect(
    page.getByRole('button', { name: 'Save', exact: true }),
  ).toBeEnabled()
  await expect(page.locator('.cm-lintRange-warning')).toHaveCount(0)
  await page.getByRole('button', { name: 'Save', exact: true }).click()
  await expect(
    page.getByText('Configuration saved', { exact: true }),
  ).toBeVisible()
  await page.reload()
  await expect(editor).toContainText('media: /public/images/')
  await expect(editor).toContainText('path: /posts/')
  await expect(editor).toContainText('type: object, component: seo')
  await expect(
    page.getByRole('link', { name: 'posts', exact: true }),
  ).toBeVisible()
})

test('managers can open and repair malformed repository configuration', async ({
  page,
}) => {
  await page.goto('/github/pagescms/fixture/malformed-config')
  const configurationLink = page.getByRole('link', {
    name: 'Configuration Invalid',
    exact: true,
  })
  await expect(page.getByRole('heading', { name: 'Overview' })).toBeVisible()
  const setup = page.getByRole('region', { name: 'Repository setup' })
  await expect(setup).toContainText('Configuration needs fixing')
  await expect(setup.locator('[data-slot="empty-icon"]')).toHaveCount(0)
  await expect(configurationLink).toBeVisible()
  await expect(page.locator('[data-sonner-toast]')).toHaveCount(0)
  await setup.getByRole('link', { name: 'Edit configuration' }).click()
  const editor = page.getByRole('textbox', { name: 'Configuration' })
  await expect(editor).toHaveText('content: [')
  await expect(configurationLink).toBeVisible()
  await expect(
    page.getByRole('button', { name: 'Save', exact: true }),
  ).toBeDisabled()
  await editor.fill(configuration)
  await page.getByRole('button', { name: 'Save', exact: true }).click()
  await expect(
    page.getByText('Configuration saved', { exact: true }),
  ).toBeVisible()
  await expect(configurationLink).toHaveCount(0)
  await page.reload()
  await expect(editor).toContainText('content:')
  await expect(
    page.getByRole('link', { name: 'Posts', exact: true }),
  ).toBeVisible()
})

test('empty configuration shows a placeholder without inserting source', async ({
  page,
}) => {
  await page.goto('/github/pagescms/fixture/unconfigured/configuration')
  const editor = page.getByRole('textbox', { name: 'Configuration' })
  await expect(page.locator('.cm-placeholder')).toHaveText(
    'media: media\ncontent:\n  - name: posts\n    type: collection\n    path: content/posts',
  )
  await expect(editor).toContainText('path: content/posts')
  await expect(
    page.getByRole('button', { name: 'Save', exact: true }),
  ).toBeDisabled()
})

test('configuration uses the full width on mobile and shows artwork beside the text on desktop', async ({
  page,
}) => {
  await page.goto('/github/pagescms/fixture/unconfigured/configuration')
  const panel = page.getByRole('region', { name: 'Configuration setup' })
  const artwork = panel
    .locator('[aria-hidden="true"]')
    .filter({ hasText: '.pages.yml' })
  const heading = panel.getByRole('heading', { name: 'Configure your project' })
  for (const width of [320, 390, 540, 1280]) {
    await page.setViewportSize({ width, height: 800 })
    if (width <= 540) {
      await expect(artwork).toBeHidden()
      await expect(heading).toBeVisible()
      const card = (await panel.boundingBox())!
      const title = (await heading.boundingBox())!
      // Only the banner padding and border should surround the text.
      expect(title.width).toBeCloseTo(card.width - 34, 0)
    } else {
      await expect(artwork).toBeVisible()
      // The sidebar transitions as the viewport crosses its desktop breakpoint.
      await expect(async () => {
        const card = (await panel.boundingBox())!
        const art = (await artwork.boundingBox())!
        const title = (await heading.boundingBox())!
        expect(art).toMatchObject({ width: 136, height: 96 })
        expect(art.x).toBeGreaterThan(title.x + title.width)
        expect(art.y + art.height / 2).toBeCloseTo(card.y + card.height / 2, 0)
      }).toPass({ timeout: 3000 })
    }
    await expect(
      panel.getByRole('button', { name: 'Import…', exact: true }),
    ).toBeVisible()
    await expect(
      panel.getByRole('link', { name: 'Read the docs' }),
    ).toBeVisible()
    expect(await panel.evaluate((el) => el.scrollWidth <= el.clientWidth)).toBe(
      true,
    )
  }
})

test('configuration import leaves an editable draft and never saves automatically', async ({
  page,
}) => {
  await page.goto('/github/pagescms/fixture/unconfigured/configuration')
  const editor = page.getByRole('textbox', { name: 'Configuration' })
  await expect(editor).toBeVisible()
  const panel = page.getByRole('region', { name: 'Configuration setup' })
  const trigger = panel.getByRole('button', { name: 'Import…', exact: true })
  await expect(page.getByRole('button', { name: 'Entry actions' })).toHaveCount(
    0,
  )
  await trigger.click()
  const dialog = page.getByRole('dialog')
  const yaml = dialog.getByLabel('YAML')
  await yaml.fill('collections: []')
  await yaml.fill('語'.repeat(90000))
  await expect(dialog.getByRole('alert')).toContainText('256 KiB')
  await expect(yaml).toHaveValue('collections: []')
  await dialog.getByLabel('config.yml').setInputFiles({
    name: 'large.yml',
    mimeType: 'text/yaml',
    buffer: Buffer.alloc(256 * 1024 + 1),
  })
  await expect(yaml).toHaveValue('collections: []')
  await dialog.getByRole('button', { name: 'Import', exact: true }).click()
  await expect(dialog.getByRole('alert')).toBeVisible()
  await dialog.getByLabel('config.yml').setInputFiles({
    name: 'config.yml',
    mimeType: 'text/yaml',
    buffer: Buffer.from(
      'collections: [{name: news, folder: articles, fields: [{name: title, widget: string}]}]',
    ),
  })
  await dialog.getByRole('button', { name: 'Import', exact: true }).click()
  await expect(
    page.getByRole('button', { name: 'Entry actions' }),
  ).toBeFocused()
  await expect(editor).toContainText('path: articles')
  await expect(
    page.getByRole('button', { name: 'Save', exact: true }),
  ).toBeEnabled()
  await page.setViewportSize({ width: 375, height: 750 })
  await expect(panel).toHaveCount(0)
  await page.getByRole('button', { name: 'Entry actions' }).click()
  await page.getByRole('menuitem', { name: 'Import…' }).click()
  await expect(dialog).toContainText('including unsaved changes')
  expect(await dialog.evaluate((el) => el.scrollWidth <= el.clientWidth)).toBe(
    true,
  )
  await dialog.getByRole('button', { name: 'Cancel' }).click()
  await expect(editor).toContainText('path: articles')
})

for (const width of [375, 1280]) {
  test(`configured projects expose import in the file menu alongside GitHub at ${width}px`, async ({
    page,
  }) => {
    await page.setViewportSize({ width, height: 750 })
    await page.goto('/github/pagescms/fixture/main/configuration')
    const header = page.locator('[data-slot="repository-page-header"]')
    await expect(header.getByRole('button', { name: /Import/ })).toHaveCount(0)
    const trigger = header.getByRole('button', { name: 'Entry actions' })
    await expect(
      page.getByRole('region', { name: 'Configuration setup' }),
    ).toHaveCount(0)
    await expect(
      page.getByRole('textbox', { name: 'Configuration' }),
    ).toBeVisible()
    await trigger.press('Enter')
    await expect(
      page.getByRole('menuitem', { name: 'View on GitHub' }),
    ).toBeVisible()
    const item = page.getByRole('menuitem', { name: 'Import…' })
    await expect(item).toBeVisible()
    await expect(
      page.getByRole('menuitem', { name: /Auto-generate/ }),
    ).toHaveCount(0)
    await expect(item).toBeFocused()
    await page.keyboard.press('Enter')
    await expect(page.getByRole('dialog')).toContainText(
      'including unsaved changes',
    )
    await page.keyboard.press('Escape')
    await expect(page.getByRole('dialog')).toHaveCount(0)
    await expect(trigger).toBeFocused()
    await expect(
      page.getByRole('button', { name: 'Save', exact: true }),
    ).toBeDisabled()
  })
}
