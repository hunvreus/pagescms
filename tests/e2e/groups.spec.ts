import { expect, test } from './test'

test('group headers avoid duplicate metadata and retain fields after opening', async ({
  page,
}) => {
  await page.goto('/github/pagescms/fixture/main/file/groups')
  await page.waitForLoadState('networkidle')
  const sidebarHeader = page.locator('[data-slot="sidebar-header"]')
  await expect(
    sidebarHeader.getByRole('link', { name: 'All projects' }),
  ).toHaveCount(0)
  await expect(
    sidebarHeader.getByRole('link', { name: 'Configuration', exact: true }),
  ).toHaveCount(0)
  await expect(
    page
      .locator('[data-slot="sidebar-content"]')
      .getByRole('link', { name: 'Configuration', exact: true }),
  ).toBeVisible()
  await expect(
    page
      .locator('[data-slot="sidebar-content"]')
      .getByText('Admin', { exact: true }),
  ).toBeVisible()
  await page.getByRole('button', { name: 'Entry actions', exact: true }).click()
  const github = page.getByRole('menuitem', {
    name: 'View on GitHub',
    exact: true,
  })
  await expect(github).toHaveAttribute(
    'href',
    /github\.com\/pagescms\/fixture\/blob\/main\//,
  )
  await page.keyboard.press('Escape')
  const groups = page.locator('[data-slot="collapsible"]')
  const authors = groups.nth(0)
  const layout = groups.nth(1)
  const name = page.getByRole('textbox', { name: 'Full name', exact: true })
  await expect(name).toHaveCount(0)
  await authors.getByRole('button', { name: 'Item #1', exact: true }).click()
  await expect(name).toHaveValue('Ronan')
  await expect(name).toHaveAttribute('readonly', '')
  await expect(authors.getByText('Readonly', { exact: true })).toHaveCount(0)
  await expect(authors.getByText('Required', { exact: true })).toHaveCount(1)
  await name.evaluate((node) => node.setAttribute('data-retained', 'yes'))
  await authors.getByRole('button', { name: 'Item #1', exact: true }).click()
  await expect(name).toBeHidden()
  await expect(page.locator('[data-retained="yes"]')).toHaveCount(1)
  await authors.getByRole('button', { name: 'Item #1', exact: true }).click()
  await expect(name).toHaveAttribute('data-retained', 'yes')
  await expect(layout.getByText('Widget', { exact: true })).toBeVisible()
  await layout.getByRole('button', { name: 'Item #1', exact: true }).click()
  const editor = page.getByRole('textbox', { name: 'Body', exact: true })
  await expect(editor).toContainText('Hello')
  await expect(layout.getByText('Required', { exact: true })).toHaveCount(0)
  await expect(layout.getByText('Widget', { exact: true })).toHaveCount(1)
  const menu = layout.getByRole('button', { name: 'Actions for item 1' })
  await menu.click()
  await page.getByRole('menuitem', { name: 'Reset block' }).click()
  await expect(page.getByRole('alertdialog')).toContainText('Reset this block?')
  await page.getByRole('button', { name: 'Cancel', exact: true }).click()
  await expect(menu).toBeFocused()
  await menu.click()
  await page.getByRole('menuitem', { name: 'Remove item' }).click()
  await expect(page.getByRole('alertdialog')).toBeVisible()
  await page.getByRole('button', { name: 'Cancel', exact: true }).click()
  await editor.evaluate((node) =>
    node.setAttribute('data-editor-retained', 'yes'),
  )
  await layout.getByRole('button', { name: 'Item #1', exact: true }).click()
  await expect(editor).toBeHidden()
  await layout.getByRole('button', { name: 'Item #1', exact: true }).click()
  await expect(editor).toHaveAttribute('data-editor-retained', 'yes')
})

test('reset clears block fields while remove deletes the list item', async ({
  page,
}) => {
  await page.goto('/github/pagescms/fixture/main/file/groups')
  await page.waitForLoadState('networkidle')
  const menu = page.getByRole('button', { name: 'Actions for item 1' })
  const reset = page.getByRole('menuitem', { name: 'Reset block' })
  const remove = page.getByRole('menuitem', { name: 'Remove item' })
  await menu.click()
  const save = page.getByRole('button', { name: 'Save', exact: true })
  await reset.click()
  await page
    .getByRole('alertdialog')
    .getByRole('button', { name: 'Reset', exact: true })
    .click()
  await menu.click()
  await expect(reset).toHaveCount(0)
  await expect(remove).toBeVisible()
  await page.keyboard.press('Escape')
  await page
    .locator('[data-slot="collapsible"]')
    .nth(1)
    .getByRole('button', { name: 'Item #1', exact: true })
    .click()
  await expect(
    page.getByText('Choose a content block', { exact: true }),
  ).toBeVisible()
  await page.getByRole('button', { name: 'Widget', exact: true }).click()
  const body = page.getByRole('textbox', { name: 'Body', exact: true })
  await expect(body).toHaveText('')
  await body.fill('First replacement')
  await page.getByRole('button', { name: 'Add item', exact: true }).click()
  await page
    .locator('[data-slot="collapsible"]')
    .last()
    .getByRole('button', { name: 'Item #2', exact: true })
    .click()
  await page.getByRole('button', { name: 'Widget', exact: true }).click()
  await body.nth(1).fill('Second retained')
  await save.click()
  await expect(save).toBeDisabled()
  await expect(save).toHaveAttribute('aria-busy', 'false')
  await page.reload()
  await page.waitForLoadState('networkidle')
  await expect(
    page.getByRole('button', { name: 'Actions for item 2', exact: true }),
  ).toBeVisible()
  await menu.click()
  await remove.click()
  await page
    .getByRole('alertdialog')
    .getByRole('button', { name: 'Remove', exact: true })
    .click()
  await expect(
    page.getByRole('button', { name: 'Actions for item 2', exact: true }),
  ).toHaveCount(0)
  await save.click()
  await expect(save).toBeDisabled()
  await expect(save).toHaveAttribute('aria-busy', 'false')
  await page.reload()
  await page.waitForLoadState('networkidle')
  await expect(
    page.getByRole('button', { name: 'Actions for item 2', exact: true }),
  ).toHaveCount(0)
  await page
    .locator('[data-slot="collapsible"]')
    .nth(1)
    .getByRole('button', { name: 'Item #1', exact: true })
    .click()
  await expect(body).toHaveText('Second retained')
})

test('duplicates a block independently and preserves the original on save', async ({
  page,
}) => {
  await page.goto('/github/pagescms/fixture/main/file/groups')
  const layout = page.locator('[data-field-path="layout"]')
  await expect(
    page
      .locator('[data-field-path="authors"]')
      .getByRole('button', { name: /Actions for item/ }),
  ).toHaveCount(0)
  await layout
    .getByRole('button', { name: 'Actions for item 1' })
    .press('Enter')
  await page.getByRole('menuitem', { name: 'Duplicate' }).press('Enter')
  const headings = page.getByRole('textbox', { name: 'Block heading' })
  await expect(headings).toHaveValue('First block')
  await headings.fill('Copy')
  await layout.getByRole('button', { name: 'Item #1', exact: true }).click()
  await expect(headings.first()).toHaveValue('First block')
  const save = page.getByRole('button', { name: 'Save', exact: true })
  await save.click()
  await expect(save).toHaveAttribute('aria-busy', 'false')
  await expect(save).toBeDisabled()
  await page.reload()
  await layout.getByRole('button', { name: 'Expand all' }).click()
  await expect(headings.first()).toHaveValue('First block')
  await expect(headings.last()).toHaveValue('Copy')
})

test('inserts above and below scalar rows and respects list limits on mobile', async ({
  page,
}) => {
  await page.setViewportSize({ width: 390, height: 844 })
  await page.goto('/github/pagescms/fixture/main/file/regression-controls')
  const list = page.locator('[data-field-path="numbers"]')
  const inputs = list.locator('input')
  await expect(inputs).toHaveCount(2)
  const menu = list.getByRole('button', {
    name: 'Actions for item 1',
    exact: true,
  })
  const original = await inputs.first().inputValue()
  await menu.click()
  await page.getByRole('menuitem', { name: 'Insert above' }).click()
  await expect(inputs).toHaveCount(3)
  await expect(inputs.nth(1)).toHaveValue(original)
  await inputs.first().fill('90')
  await menu.click()
  await page.getByRole('menuitem', { name: 'Insert below' }).click()
  await expect(inputs).toHaveCount(4)
  await expect(inputs.first()).toHaveValue('90')
  await expect(inputs.nth(2)).toHaveValue(original)
  await menu.click()
  for (const name of ['Insert above', 'Insert below', 'Duplicate'])
    await expect(page.getByRole('menuitem', { name })).toBeDisabled()
  await expect(
    page.getByRole('menuitem', { name: 'Remove item' }),
  ).toBeEnabled()
})

test('standalone objects retain edits, expand on validation and save without a list wrapper', async ({
  page,
}) => {
  await page.goto('/github/pagescms/fixture/main/file/seo')
  const group = page.locator('[data-field-path="meta"]')
  const toggle = group.getByRole('button', { name: 'About us', exact: true })
  const title = page.getByRole('textbox', { name: 'Page title', exact: true })
  await expect(toggle).toHaveAttribute('aria-expanded', 'false')
  await expect(title).toHaveCount(0)
  await toggle.press('Enter')
  await title.fill('')
  const fallback = group.getByRole('button', { name: 'SEO', exact: true })
  await fallback.press('Space')
  await expect(title).toBeHidden()
  const save = page.getByRole('button', { name: 'Save', exact: true })
  await save.click()
  await expect(title).toBeVisible()
  await expect(title).toBeFocused()
  await title.fill('Studio')
  await group.getByRole('button', { name: 'Studio', exact: true }).click()
  await expect(title).toBeHidden()
  await save.click()
  await expect(save).toHaveAttribute('aria-busy', 'false')
  await expect(save).toBeDisabled()
  await page.reload()
  await group.getByRole('button', { name: 'Studio', exact: true }).click()
  await expect(title).toHaveValue('Studio')
  await expect(
    group.getByRole('button', { name: /Actions for item/ }),
  ).toHaveCount(0)
})
