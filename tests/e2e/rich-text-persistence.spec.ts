import type { Page } from '@playwright/test'
import { expect, test } from './test'

const entry =
  '/github/pagescms/fixture/main/collection/posts/entry/content/posts/hello.md'

async function saveAndReload(page: Page) {
  const save = page.getByRole('button', { name: 'Save', exact: true })
  await expect(save).toBeEnabled()
  const response = page.waitForResponse(
    (result) =>
      result.url().includes('/api/entries/structured') &&
      result.request().method() === 'PATCH',
  )
  await save.click()
  expect((await response).ok()).toBe(true)
  await expect(save).toBeDisabled()
  await expect(save).toHaveAttribute('aria-busy', 'false')
  await page.reload()
  await page.waitForLoadState('networkidle')
}

test('existing and new blocks retain rich text and sibling values through repeated saves', async ({
  page,
}) => {
  await page.goto(entry)
  await expect(
    page.getByRole('textbox', { name: 'Body', exact: true }),
  ).toBeVisible()
  await page.waitForLoadState('networkidle')
  await page.goto('/github/pagescms/fixture/main/file/groups')
  await page.waitForLoadState('networkidle')
  await page
    .getByRole('button', { name: 'Item #1', exact: true })
    .last()
    .click()
  const body = page.getByRole('textbox', { name: 'Body', exact: true })
  const headings = page.getByRole('textbox', {
    name: 'Block heading',
    exact: true,
  })
  await expect(body).toHaveText('Hello')
  await body.click()
  await page.keyboard.press('ControlOrMeta+End')
  await page.keyboard.type(' existing edit')
  await headings.fill('Edited existing heading')
  await page.getByRole('button', { name: 'Add item', exact: true }).click()
  await page.getByRole('button', { name: 'Item #2', exact: true }).click()
  await page.getByRole('button', { name: 'Widget', exact: true }).click()
  await body.nth(1).click()
  await page.keyboard.type('New block text')
  await headings.nth(1).fill('New heading')
  await saveAndReload(page)
  await page.getByRole('button', { name: 'Expand all', exact: true }).click()
  await expect(body.first()).toHaveText('Hello existing edit')
  await expect(body.nth(1)).toHaveText('New block text')
  await expect(headings.first()).toHaveValue('Edited existing heading')
  await expect(headings.nth(1)).toHaveValue('New heading')
  await body.nth(1).click()
  await page.keyboard.press('ControlOrMeta+End')
  await page.keyboard.type(' second save')
  await saveAndReload(page)
  await page.getByRole('button', { name: 'Expand all', exact: true }).click()
  await expect(body.first()).toHaveText('Hello existing edit')
  await expect(body.nth(1)).toHaveText('New block text second save')
  await page.getByRole('radio', { name: 'Source', exact: true }).nth(1).click()
  await page.getByRole('radio', { name: 'Source', exact: true }).first().click()
  await expect(
    page.getByRole('textbox', { name: 'Body source', exact: true }).first(),
  ).toHaveValue('Hello existing edit')
  await expect(
    page.getByRole('textbox', { name: 'Body source', exact: true }).nth(1),
  ).toHaveValue('New block text second save')
})

test('a new collection entry retains rich text when edited again as an existing entry', async ({
  page,
}) => {
  await page.goto('/github/pagescms/fixture/main/collection/posts/new')
  await page.waitForLoadState('networkidle')
  await page
    .getByRole('textbox', { name: 'Title', exact: true })
    .fill('Persistence entry')
  const body = page.getByRole('textbox', { name: 'Body', exact: true })
  await expect(body).toBeVisible()
  await body.click()
  await page.keyboard.type('New entry body')
  await page.getByRole('button', { name: 'Create entry', exact: true }).click()
  await expect(page).toHaveURL(/entry\/content\/posts\/persistence-entry\.md$/)
  await page.reload()
  await page.waitForLoadState('networkidle')
  await expect(body).toHaveText('New entry body')
  await body.click()
  await page.keyboard.press('ControlOrMeta+End')
  await page.keyboard.type(' existing entry edit')
  await page
    .getByRole('textbox', { name: 'Title', exact: true })
    .fill('Updated entry title')
  await saveAndReload(page)
  await expect(body).toHaveText('New entry body existing entry edit')
  await expect(
    page.getByRole('textbox', { name: 'Title', exact: true }),
  ).toHaveValue('Updated entry title')
  await page.getByRole('radio', { name: 'Source', exact: true }).click()
  await expect(
    page.getByRole('textbox', { name: 'Body source', exact: true }),
  ).toHaveValue('New entry body existing entry edit')
})

test('HTML rich text retains edits to existing content and an emptied field', async ({
  page,
}) => {
  await page.goto('/github/pagescms/fixture/main/file/html-editor')
  await page.waitForLoadState('networkidle')
  const body = page.getByRole('textbox', { name: 'HTML body', exact: true })
  await expect(body).toContainText('HTML title')
  await body.click()
  await page.keyboard.press('ControlOrMeta+End')
  await page.keyboard.type(' existing HTML edit')
  await saveAndReload(page)
  await expect(body).toContainText('existing HTML edit')
  await page.getByRole('radio', { name: 'Source', exact: true }).click()
  const source = page.getByRole('textbox', {
    name: 'HTML body source',
    exact: true,
  })
  await expect(source).toHaveValue(/existing HTML edit/)
  await source.fill('')
  await page.getByRole('radio', { name: 'Editor', exact: true }).click()
  await expect(body).toHaveText('')
  await body.click()
  await page.keyboard.type('New HTML content')
  await saveAndReload(page)
  await expect(body).toHaveText('New HTML content')
  await page.getByRole('radio', { name: 'Source', exact: true }).click()
  await expect(source).toHaveValue('<p>New HTML content</p>')
})

test('rich-text uploads over 1 MB with spaces in their filenames survive save/reload', async ({
  page,
}) => {
  await page.goto(
    '/github/pagescms/fixture/main/collection/posts/entry/content/posts/hello.md',
  )
  const editor = page.getByRole('textbox', { name: 'Body', exact: true })
  await editor.click()
  await editor.evaluate((element) => {
    const bytes = new Uint8Array(1_100_000)
    bytes.set([137, 80, 78, 71])
    const data = new DataTransfer()
    data.items.add(
      new File([bytes], 'over one megabyte.png', { type: 'image/png' }),
    )
    const event = new ClipboardEvent('paste', {
      bubbles: true,
      cancelable: true,
    })
    Object.defineProperty(event, 'clipboardData', { value: data })
    element.dispatchEvent(event)
  })
  await expect(page.getByText('1 file uploaded', { exact: true })).toBeVisible()
  await expect(editor.locator('img[alt="over one megabyte.png"]')).toHaveCount(
    1,
  )
  await page
    .getByRole('radiogroup', { name: 'Body mode' })
    .getByRole('radio', { name: 'Source', exact: true })
    .click()
  await expect(
    page.getByRole('textbox', { name: 'Body source', exact: true }),
  ).toHaveValue(/over%20one%20megabyte\.png/)
  await page.getByRole('button', { name: 'Save', exact: true }).click()
  await expect(page.getByText('File saved', { exact: true })).toBeVisible()
  await page.reload()
  await expect(editor.locator('img[alt="over one megabyte.png"]')).toHaveCount(
    1,
  )
})

test('literal numbered paragraphs survive two visual saves and reloads', async ({
  page,
}) => {
  await page.goto(entry)
  await page.getByRole('radio', { name: 'Source', exact: true }).click()
  const markdown = [
    '1\\) First point',
    '12\\. Another point',
    '1. Real list',
    '```\n1) code\n```',
    'Tail',
  ].join('\n\n')
  await page
    .getByRole('textbox', { name: 'Body source', exact: true })
    .fill(markdown)
  await page.getByRole('radio', { name: 'Editor', exact: true }).click()
  const body = page.getByRole('textbox', { name: 'Body', exact: true })
  for (let pass = 1; pass <= 2; pass++) {
    await body.locator('p').last().click()
    await page.keyboard.press('End')
    await page.keyboard.type('!')
    await saveAndReload(page)
    await expect(body.locator(':scope > p').first()).toHaveText(
      '1) First point',
    )
    await expect(body.locator(':scope > p').nth(1)).toHaveText(
      '12. Another point',
    )
    await expect(body.locator('ol > li')).toHaveText('Real list')
    await expect(body.locator('pre code')).toHaveText('1) code')
    await expect(body.locator('p').last()).toHaveText('Tail' + '!'.repeat(pass))
  }
})

for (const format of ['markdown', 'html'] as const) {
  test(`preserves template source through two saved ${format} edits`, async ({
    page,
  }) => {
    const html = format === 'html'
    const embed =
      '{{< embed\nurl="https://example.org/photos/"\nimage="https://example.org/media/example%20photo.jpg"\ntitle="Photo >}} gallery"\ndescription="A collection of photos."\n>}}'
    const inline =
      'Before [[% *literal* %]] {{% note %}}editable{{% /note %}} {% if user %}Hello {{ user.name }}{% endif %}'
    const link = `<a href='{{< ref "about.md?a=1&amp;b=2" >}}'>About</a>`
    const image = `<img src='{{< asset "a.png" >}}' alt="Alt">`
    const compact =
      '{{<highlight go>}}code{{</highlight>}} {{</* note */>}} {{<figure src="a.png">}} {{<br>}}'
    const source = html
      ? `<p>${embed}</p><p>${inline} ${link}</p><p>${compact}</p>${image}<p>Tail</p>`
      : [
          embed,
          `Before\n${embed}\nAfter`,
          inline,
          compact,
          '{{< details >}}\nHidden **text**\n{{< /details >}}',
          '[{{< icon "x" >}} Docs]({{< ref "a.md" >}})',
          '[Docs]({{< ref "docs/intro.md" >}}) and [Intro]({{<relref "docs/intro.md">}}#intro)',
          '![Alt]({{< asset "a.png" >}})',
          '> [!TIP]\n> **Read** this.',
          '> \\[!NOTE\\]\n> Literal.',
          'Tail',
        ].join('\n\n')
    await page.goto(
      html ? '/github/pagescms/fixture/main/file/html-editor' : entry,
    )
    const mode = (name: string) =>
      page.getByRole('radio', { name, exact: true })
    const raw = page.getByRole('textbox', {
      name: html ? 'HTML body source' : 'Body source',
      exact: true,
    })
    await mode('Source').click()
    await raw.fill(source)
    for (let edit = 1; edit <= 2; edit++) {
      await mode('Editor').click()
      const body = page.getByRole('textbox', {
        name: html ? 'HTML body' : 'Body',
        exact: true,
      })
      await expect(body.locator('[data-editor-template]')).toHaveCount(
        html ? 12 : 16,
      )
      await body.locator('p').last().click()
      await page.keyboard.press('End')
      await page.keyboard.type('!')
      await saveAndReload(page)
      await mode('Source').click()
      await expect(raw).toHaveValue(
        source.replace('Tail', 'Tail' + '!'.repeat(edit)),
      )
    }
  })
}

test('table menu keeps headers, row contents and column alignment through save', async ({
  page,
}) => {
  await page.goto(entry)
  const editor = page.getByRole('textbox', { name: 'Body', exact: true })
  await expect(editor).toBeVisible()
  await page.getByRole('radio', { name: 'Source', exact: true }).click()
  const source = page.getByRole('textbox', { name: 'Body source', exact: true })
  await source.click()
  await page.keyboard.press('ControlOrMeta+a')
  await page.keyboard.insertText(
    '| Name | Rank |\n| --- | --- |\n| First | 10 |\n| Second | 2 |',
  )
  await page.getByRole('radio', { name: 'Editor', exact: true }).click()
  const cells = editor.locator('td')
  const item = (name: string) =>
    page.getByRole('menuitem', { name, exact: true })
  await cells.nth(1).click({ button: 'right' })
  await item('Sort ascending').click()
  await expect(cells.first()).toHaveText('Second')
  await cells.nth(1).click({ button: 'right' })
  await item('Align column').hover()
  await item('Align right').click()
  await expect(cells.nth(1)).toHaveCSS('text-align', 'right')
  await cells.first().click({ button: 'right' })
  await item('Move').hover()
  await item('Move column right').click()
  await expect(cells.first()).toHaveText('2')
  await saveAndReload(page)
  await expect(editor.locator('th')).toHaveText(['Rank', 'Name'])
  await expect(cells).toHaveText(['2', 'Second', '10', 'First'])
  await expect(cells.first()).toHaveCSS('text-align', 'right')
})
