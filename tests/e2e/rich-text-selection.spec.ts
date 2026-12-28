import { expect, test } from './test'

for (const theme of ['light', 'dark'] as const) {
  for (const format of ['markdown', 'html'] as const) {
    test(`${theme} ${format} block selection keeps text readable without changing content`, async ({
      page,
    }) => {
      await page.addInitScript(
        (value) => localStorage.setItem('theme', value),
        theme,
      )
      await page.goto(
        format === 'html'
          ? '/github/pagescms/fixture/main/file/html-editor'
          : '/github/pagescms/fixture/main/collection/posts/entry/content/posts/hello.md',
      )
      const editor = page.getByRole('textbox', {
        name: format === 'html' ? 'HTML body' : 'Body',
        exact: true,
      })
      await expect(editor).toBeVisible()
      const paragraph = editor.locator('p').first()
      const before = await paragraph.innerText()
      await paragraph.click({ modifiers: ['ControlOrMeta'] })
      await expect(paragraph).toHaveClass(/ProseMirror-selectednode/)
      const colors = await paragraph.evaluate((element) => ({
        text: getComputedStyle(element).color,
        selectedText: getComputedStyle(element, '::selection').color,
      }))
      expect(colors.selectedText).toBe(colors.text)
      await expect(paragraph).toHaveText(before)
      await expect(
        page.getByRole('button', { name: 'Save', exact: true }),
      ).toBeDisabled()
    })
  }
}

test('keeps matching slash commands mounted while filtering', async ({
  page,
}) => {
  await page.goto('/github/pagescms/fixture/main/file/html-editor')
  const editor = page.getByRole('textbox', { name: 'HTML body', exact: true })
  await expect(editor).toContainText('HTML title')
  await editor.click()
  await page.keyboard.press('ControlOrMeta+End')
  await page.keyboard.press('Enter')
  await page.keyboard.type('/')
  const headings = page.getByRole('button', { name: /^Heading [123]$/ })
  await expect(headings).toHaveCount(3)
  const original = await Promise.all(
    (await headings.all()).map((heading) => heading.elementHandle()),
  )
  await page.keyboard.type('h')
  await expect(headings).toHaveCount(3)
  expect(
    await Promise.all(
      original.map((node) => node.evaluate((element) => element.isConnected)),
    ),
  ).toEqual([true, true, true])
})

test('editor tables show a full grid and keep wide rows inside the field', async ({
  page,
}) => {
  await page.goto('/github/pagescms/fixture/main/file/html-editor')
  const editor = page.getByRole('textbox', { name: 'HTML body', exact: true })
  await expect(editor).toContainText('HTML title')
  await editor.click()
  await page.keyboard.press('ControlOrMeta+End')
  await page.keyboard.press('Enter')
  await page.keyboard.type('/table')
  await page.getByRole('button', { name: 'Table', exact: true }).click()
  const table = editor.locator('table').last()
  const cell = table.locator('td').first()
  const header = table.locator('th').first()
  await expect(cell).toHaveCSS('border-right-width', '1px')
  await expect(header).not.toHaveCSS('background-color', 'rgba(0, 0, 0, 0)')
  const wrapper = editor.locator('.tableWrapper').last()
  await expect(wrapper).toHaveCSS('scrollbar-width', 'thin')
  await table.hover()
  const plusColumn = wrapper.getByRole('button', { name: 'Add column' })
  const plusRow = wrapper.getByRole('button', { name: 'Add row' })
  await expect(plusColumn).toHaveCSS('opacity', '1')
  expect(
    await table.evaluate(
      (el) => el.clientWidth / el.parentElement!.clientWidth,
    ),
  ).toBeGreaterThan(0.9)
  await plusColumn.click()
  await expect(table.locator('th')).toHaveCount(4)
  await plusRow.click()
  await expect(table.locator('tr')).toHaveCount(4)
  await cell.click()
  await page.mouse.move(0, 0)
  await expect(plusRow).toHaveCSS('opacity', '1')
  await expect(cell).toHaveClass(/has-focus/)
  await page.keyboard.press('Tab')
  await expect(table.locator('td').nth(1)).toHaveClass(/has-focus/)
  await page.keyboard.press('Shift+F10')
  await page.getByRole('menuitem', { name: 'Select row' }).click()
  const selection = table.locator('.selectedCell')
  await expect(selection).toHaveCount(4)
  await page.keyboard.press('Shift+F10')
  await expect(
    page.getByRole('menuitem', { name: 'Select column' }),
  ).toBeVisible()
  await page.keyboard.press('Escape')
  await expect(selection).toHaveCount(4)
  const borders = await selection.evaluateAll((cells) =>
    cells.map((el) => getComputedStyle(el, '::after').borderWidth),
  )
  expect(borders).toEqual([
    '1px 0px 1px 1px',
    '1px 0px',
    '1px 0px',
    '1px 1px 1px 0px',
  ])
  const headerStyle = await header.evaluate((el) => {
    const style = getComputedStyle(el)
    return [
      style.backgroundColor,
      style.borderRightColor,
      style.borderBottomColor,
    ]
  })
  await header.click({ button: 'right' })
  await expect(
    page.getByRole('menuitem', { name: 'Delete row' }),
  ).toBeDisabled()
  await page.getByRole('menuitem', { name: 'Select column' }).click()
  await expect(selection).toHaveCount(4)
  await expect(header).toHaveClass(/selectedCell/)
  await expect(header).toHaveCSS('background-color', headerStyle[0])
  await expect(header).toHaveCSS('border-right-color', headerStyle[1])
  await expect(header).toHaveCSS('border-bottom-color', headerStyle[2])
  await expect(header).not.toHaveCSS('background-image', 'none')
  await cell.click()
  await cell.dragTo(table.locator('td').nth(5))
  await expect(selection).toHaveCount(4)
  expect(
    await selection.evaluateAll((cells) =>
      cells.map((el) => getComputedStyle(el, '::after').borderWidth),
    ),
  ).toEqual([
    '1px 0px 0px 1px',
    '1px 1px 0px 0px',
    '0px 0px 1px 1px',
    '0px 1px 1px 0px',
  ])
  await editor.evaluate((el) => (el.style.width = '260px'))
  expect(await wrapper.evaluate((el) => el.scrollWidth > el.clientWidth)).toBe(
    true,
  )
  expect(await editor.evaluate((el) => el.scrollWidth <= el.clientWidth)).toBe(
    true,
  )
})
