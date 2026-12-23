import type { Locator } from '@playwright/test'
import { expect, test } from './test'

test.beforeEach(async ({ page }) => {
  await page.route(/^https:\/\//, (route) =>
    route.fulfill({ contentType: 'text/html', body: 'Preview' }),
  )
})

async function pasteText(body: Locator, text: string) {
  await body.evaluate((element, value) => {
    const clipboardData = new DataTransfer()
    clipboardData.setData('text/plain', value)
    // Firefox ignores clipboardData passed to the ClipboardEvent constructor.
    const event = new ClipboardEvent('paste', {
      bubbles: true,
      cancelable: true,
    })
    Object.defineProperty(event, 'clipboardData', { value: clipboardData })
    element.dispatchEvent(event)
  }, text)
}
const lineEnd = process.platform === 'darwin' ? 'Meta+ArrowRight' : 'End'

for (const html of [false, true]) {
  test(`existing iframe survives unrelated edits in ${html ? 'HTML' : 'Markdown'} without loading`, async ({
    page,
  }) => {
    await page.goto(
      html
        ? '/github/pagescms/fixture/main/file/html-editor'
        : '/github/pagescms/fixture/main/collection/posts/entry/content/posts/hello.md',
    )
    const name = html ? 'HTML body' : 'Body'
    const body = page.getByRole('textbox', { name, exact: true })
    await expect(body).toBeVisible()
    const source = page.getByRole('textbox', {
      name: name + ' source',
      exact: true,
    })
    const toggle = (label: string) =>
      page.getByRole('radio', { name: label, exact: true }).click()
    const frame = `<iframe title='Original' src="https://example.org/embed?a=1&amp;b=2" allowfullscreen></iframe>`
    await toggle('Source')
    await source.fill(
      '<p>Before</p>\n\n' +
        frame +
        '\n\n<iframe class="discard" src="https://example.org/remove"></iframe>\n\n<p>After</p>',
    )
    await toggle('Editor')
    await expect(body.locator('[data-editor-frame]')).toHaveCount(1, {
      timeout: 3500,
    })
    await expect(body.locator('iframe')).toHaveCount(0)
    await body.getByText('After', { exact: true }).click()
    await page.keyboard.type('edited')
    await toggle('Source')
    await expect(source).toContainText(frame)
    await expect(source).not.toContainText('/remove')
    await expect(source).toContainText('edited')
  })
}

const url = '/github/pagescms/fixture/main/file/embeds'
const youtube = 'https://youtu.be/dQw4w9WgXcQ'
test('offers a link first and persists the chosen player', async ({ page }) => {
  const blocked: string[] = []
  page.on('request', (request) => {
    if (new URL(request.url()).hostname === 'example.org')
      blocked.push(request.url())
  })
  await page.goto(url)
  const body = page.getByRole('textbox', { name: 'Body', exact: true })
  await expect(body.locator('[data-editor-frame]')).toHaveCount(3)
  await expect(body.locator('iframe')).toHaveCount(2)
  await expect(body.locator('iframe').first()).toHaveAttribute(
    'loading',
    'lazy',
  )
  const disabled = body
    .locator('[data-editor-frame]')
    .filter({ hasText: 'Preview disabled' })
  await expect(disabled.getByText('Legacy widget')).toBeVisible()
  await expect(disabled.getByText('example.org')).toBeVisible()
  await expect(disabled.locator('svg[aria-hidden="true"]')).toBeVisible()
  await expect(body).not.toContainText('<iframe')
  await expect(body.frameLocator('iframe').first().locator('body')).toHaveText(
    'Preview',
  )
  const paragraph = body.getByText('Add your own embed below.')
  await paragraph.click()
  await paragraph.selectText()
  await page.keyboard.press(lineEnd)
  const paste = async (text: string) => {
    await page.keyboard.press('Enter')
    await pasteText(body, text)
  }
  const embed = page.getByRole('button', { name: 'Embed', exact: true })
  await paste('https://example.org/other')
  await expect(embed).toHaveCount(0)
  await paste(youtube)
  await expect(embed).toBeVisible()
  await expect(
    page.getByRole('group', { name: 'Embed', exact: true }).getByRole('status'),
  ).toContainText('Down Arrow')
  await page.keyboard.press('ArrowDown')
  await expect(embed).toBeFocused()
  await page.keyboard.press('Escape')
  await expect(body).toBeFocused()
  await expect(body.locator('a').filter({ hasText: youtube })).toHaveCount(1)
  await paste(youtube)
  await embed.click({ timeout: 3500 })
  await expect(body.locator('[data-editor-frame]')).toHaveCount(4)
  await page.getByRole('button', { name: 'Save', exact: true }).click()
  await expect(page.getByText('File saved', { exact: true })).toBeVisible()
  await page.reload()
  await expect(body.locator('[data-editor-frame]')).toHaveCount(4)
  await page.getByRole('radio', { name: 'Source', exact: true }).click()
  const source = page.getByRole('textbox', { name: 'Body source', exact: true })
  await expect(source).toContainText(
    'https://www.youtube-nocookie.com/embed/dQw4w9WgXcQ',
  )
  await expect(source).toContainText('https://example.org/legacy')
  expect(blocked).toEqual([])
})
test('slash aliases insert only approved frames with rebuilt attributes', async ({
  page,
}) => {
  await page.goto(url)
  const body = page.getByRole('textbox', { name: 'Body', exact: true })
  const paragraph = body.getByText('Add your own embed below.')
  await paragraph.click()
  await paragraph.selectText()
  await page.keyboard.press(lineEnd)
  await page.keyboard.press('Enter')
  await page.keyboard.type('/youtube')
  await page
    .getByText('Embed', { exact: true })
    .first()
    .click({ timeout: 4000 })
  const dialog = page.getByRole('dialog')
  const input = dialog.getByRole('textbox')
  const submit = dialog.getByRole('button', { name: 'Embed', exact: true })
  await input.fill('https://www.openstreetmap.org.evil.org/')
  const error = dialog.getByRole('alert')
  await expect(error).toHaveCount(0)
  await submit.click()
  await expect(error).toBeVisible()
  await expect(input).toHaveAccessibleDescription(
    'Use an allowed HTTPS URL or iframe.',
  )
  await input.fill('<iframe ></iframe>')
  await expect(error).toHaveCount(0)
  await input.press('Enter')
  await expect(error).toBeVisible()
  await input.fill(
    '<iframe src="https://maps.example.org/export/embed.html" srcdoc="untrusted" onload="alert(1)" allow="camera" title="City"></iframe>',
  )
  await submit.click()
  await expect(body.locator('[data-editor-frame]')).toHaveCount(4)
  const custom = body.locator('iframe[src^="https://maps.example.org/"]')
  await expect(custom).toHaveAttribute('sandbox', 'allow-scripts')
  await expect(custom).toHaveAttribute('referrerpolicy', 'no-referrer')
  await expect(custom).toHaveAttribute('loading', 'lazy')
  await page.getByRole('radio', { name: 'Source', exact: true }).click()
  const source = page.getByRole('textbox', { name: 'Body source', exact: true })
  await expect(source).toContainText('title="City"')
  await expect(source).toContainText('referrerpolicy="no-referrer"')
  await expect(source).toContainText('sandbox="allow-scripts"')
  await expect(source).not.toContainText(/srcdoc|onload|camera|youtube$/)
})

test('iframe paste is code by default and canonical only after confirmation', async ({
  page,
}) => {
  await page.goto(url)
  const body = page.getByRole('textbox', { name: 'Body', exact: true })
  const paragraph = body.getByText('Add your own embed below.')
  await paragraph.click()
  await paragraph.selectText()
  await page.keyboard.press(lineEnd)
  await page.keyboard.press('Enter')
  await pasteText(
    body,
    '<iframe src="https://player.vimeo.com/video/1234" onload="bad()" allow="camera"></iframe>',
  )
  const player = body.locator(
    'iframe[src="https://player.vimeo.com/video/1234"]',
  )
  await expect(body.locator('pre code')).toContainText('player.vimeo.com')
  await expect(player).toHaveCount(0)
  await page
    .getByRole('button', { name: 'Embed', exact: true })
    .click({ timeout: 3500 })
  await expect(player).toBeVisible()
  await expect(player).not.toHaveAttribute('onload')
  await expect(player).not.toHaveAttribute('allow')
  await page.getByRole('radio', { name: 'Source', exact: true }).click()
  const source = page.getByRole('textbox', { name: 'Body source', exact: true })
  await expect(source).toContainText(
    '<iframe src="https://player.vimeo.com/video/1234"',
  )
  await expect(source).not.toContainText(/bad\(\)|camera/)
})

test('disabled embeds keep raw pastes inert and do not offer a player', async ({
  page,
}) => {
  await page.goto(
    '/github/pagescms/fixture/main/collection/posts/entry/content/posts/hello.md',
  )
  const body = page.getByRole('textbox', { name: 'Body', exact: true })
  await body.click()
  await page.keyboard.press(lineEnd)
  const raw = '<iframe src="https://example.org/f"></iframe>'
  await pasteText(body, raw)
  await expect(body.locator('code')).toContainText(raw)
  await page.keyboard.press('Enter')
  await pasteText(body, youtube)
  await expect(
    page.getByRole('button', { name: 'Embed', exact: true }),
  ).toHaveCount(0)
  await expect(body.locator('[data-editor-frame], iframe')).toHaveCount(0)
  await page.getByRole('radio', { name: 'Source', exact: true }).click()
  await expect(
    page.getByRole('textbox', { name: 'Body source', exact: true }),
  ).not.toContainText('CMS.' + raw)
})

test('OpenStreetMap loads on request with its own origin for tile requests', async ({
  page,
}) => {
  await page.addInitScript(() => {
    Object.defineProperty(crypto, 'randomUUID', { value: undefined })
  })
  const requests: string[] = []
  await page.route('https://www.openstreetmap.org/**', async (route) => {
    requests.push(route.request().url())
    await route.fulfill({ contentType: 'text/html', body: 'Map' })
  })
  await page.goto('/github/pagescms/fixture/main/file/html-editor')
  const body = page.getByRole('textbox', { name: 'HTML body', exact: true })
  await expect(body).toBeVisible()
  await page.getByRole('radio', { name: 'Source', exact: true }).click()
  const source = page.getByRole('textbox', {
    name: 'HTML body source',
    exact: true,
  })
  const raw =
    '<iframe src="https://www.openstreetmap.org/export/embed.html" title="Paris"></iframe>'
  await source.fill(raw + '<p>Add your own embed below.</p>')
  await page.getByRole('radio', { name: 'Editor', exact: true }).click()
  await expect(body.locator('iframe')).toHaveCount(0)
  const load = body.getByRole('button', { name: /OpenStreetMap/ })
  await expect(load).toBeVisible()
  const label = body.getByText('OpenStreetMap', { exact: true })
  await expect(body.locator('[data-editor-frame] svg')).toBeVisible()
  await label.click()
  await expect(body.locator('.ProseMirror-selectednode')).toContainText(
    'OpenStreetMap',
  )
  await expect(body.locator('iframe')).toHaveCount(0)
  expect(requests).toHaveLength(0)
  await load.press('Enter')
  await expect(body.locator('iframe')).toBeFocused()
  await page.keyboard.type('xyz')
  await expect(body.locator('iframe')).toHaveAttribute(
    'sandbox',
    'allow-scripts allow-same-origin allow-presentation',
  )
  await expect(body.frameLocator('iframe').locator('body')).toHaveText('Map')
  expect(requests).toHaveLength(1)
  const map = body
    .locator('[data-editor-frame]')
    .filter({ has: page.locator('iframe') })
  await expect(map).toHaveCSS('padding', '0px')
  await expect(map).toHaveClass(/ProseMirror-selectednode/)
  await expect(map).not.toHaveCSS('box-shadow', 'none')
  await body.getByText('Add your own embed below.').click()
  await expect(map).not.toHaveClass(/ProseMirror-selectednode/)
  await body.getByText('Add your own embed below.').dblclick()
  const toolbar = page.getByRole('combobox', { name: 'Block style' })
  await expect(toolbar).toBeVisible()
  await map.click()
  await expect(map).toHaveClass(/ProseMirror-selectednode/)
  await expect(toolbar).toBeHidden({ timeout: 2000 })
  await page.getByRole('radio', { name: 'Source', exact: true }).click()
  await expect(source).toContainText(raw)
  await page.getByRole('radio', { name: 'Editor', exact: true }).click()
  await body.getByText('Add your own embed below.').click()
  await load.click()
  await expect(body.frameLocator('iframe').locator('body')).toHaveText('Map')
  await expect(map).not.toHaveClass(/ProseMirror-selectednode/)
  await page.keyboard.type('xyz')
  await expect(map).toHaveCount(1)
  await map.click()
  await page.keyboard.press('Backspace')
  await expect(body.locator('[data-editor-frame]')).toHaveCount(0)
  expect(requests).toHaveLength(2)
})

test('pasted JPEGs take precedence over embed links and replace the approved file', async ({
  page,
}) => {
  await page.goto(url)
  const body = page.getByRole('textbox', { name: 'Body', exact: true })
  const writes: Array<{
    filename: string
    content: string
    expectedVersion?: string
  }> = []
  page.on('request', (request) => {
    if (
      request.method() === 'POST' &&
      new URL(request.url()).pathname === '/api/media/files'
    )
      writes.push(request.postDataJSON())
  })
  for (const color of ['red', 'blue']) {
    if (color === 'red') {
      await body.getByText('Add your own embed below.').click()
      await page.keyboard.press(lineEnd)
      await page.keyboard.press('Enter')
    } else {
      // The image toolbar can cover the paragraph above the first upload.
      await body.locator('p').last().click()
    }
    const bytes = await body.evaluate(
      async (el, { color: fill, youtube: link }) => {
        const canvas = document.createElement('canvas')
        canvas.width = canvas.height = 16
        const ctx = canvas.getContext('2d')!
        ctx.fillStyle = fill
        ctx.fillRect(0, 0, 16, 16)
        const data = new DataTransfer()
        data.setData('text/plain', link)
        const blob = await new Promise<Blob>((resolve) =>
          canvas.toBlob((b) => resolve(b!), 'image/jpeg'),
        )
        data.items.add(new File([blob], 'Cover.jpg', { type: 'image/jpeg' }))
        const event = new ClipboardEvent('paste', {
          bubbles: true,
          cancelable: true,
        })
        Object.defineProperty(event, 'clipboardData', { value: data })
        el.dispatchEvent(event)
        return canvas.toDataURL('image/jpeg').split(',')[1]
      },
      { color, youtube },
    )
    if (color === 'blue') {
      await expect(body.locator('img')).toHaveCount(2)
      await page
        .getByRole('dialog', { name: /already exists/ })
        .getByRole('button', { name: 'Replace', exact: true })
        .click()
    }
    await expect.poll(() => writes.at(-1)?.content === bytes).toBe(true)
    await expect(
      body.locator('img[alt="Cover.jpg"][src*="asset="]'),
    ).toHaveCount(color === 'red' ? 1 : 2)
    await expect(body.locator('[data-editor-frame]')).toHaveCount(3)
  }
  expect(writes.at(-1)?.expectedVersion).toBeTruthy()
  expect(writes.at(-1)?.filename).toBe(writes[0].filename)
  await page.getByRole('button', { name: 'Save', exact: true }).click()
  await expect(page.getByText('File saved', { exact: true })).toBeVisible()
  await page.reload()
  await expect(body.locator('img[alt="Cover.jpg"]')).toHaveCount(2)
})

test('the paste menu releases keyboard focus outside the editor', async ({
  page,
}) => {
  await page.goto(url)
  const body = page.getByRole('textbox', { name: 'Body', exact: true })
  await body.getByText('Add your own embed below.').click()
  await page.keyboard.press(lineEnd)
  await page.keyboard.press('Enter')
  await pasteText(body, youtube)
  const embed = page.getByRole('button', { name: 'Embed', exact: true })
  await expect(embed).toBeVisible()
  const save = page.getByRole('button', { name: 'Save', exact: true })
  await save.focus()
  await expect(embed).toHaveCount(0)
  await page.keyboard.press('ArrowDown')
  await expect(save).toBeFocused()
})

test('list items keep pasted links and clipboard HTML cannot forge a saved frame', async ({
  page,
}) => {
  await page.goto(url)
  const body = page.getByRole('textbox', { name: 'Body', exact: true })
  await body.getByText('Add your own embed below.').click()
  await page.keyboard.press(lineEnd)
  await page.keyboard.press('Enter')
  await page.keyboard.type('- ')
  await expect(body.locator('li')).toHaveCount(1)
  await pasteText(body, youtube)
  await expect(body.locator('li')).toContainText(youtube)
  await expect(
    page.getByRole('button', { name: 'Embed', exact: true }),
  ).toHaveCount(0)
  await page.keyboard.press('Enter')
  await page.keyboard.press('Enter')
  await body.evaluate((el) => {
    const data = new DataTransfer()
    data.setData(
      'text/html',
      '<div data-editor-frame>&lt;iframe src="https://maps.example.org/pasted"&gt;&lt;/iframe&gt;</div>',
    )
    const event = new ClipboardEvent('paste', {
      bubbles: true,
      cancelable: true,
    })
    Object.defineProperty(event, 'clipboardData', { value: data })
    el.dispatchEvent(event)
  })
  await expect(body).toContainText('maps.example.org/pasted')
  await expect(body.locator('[data-editor-frame]')).toHaveCount(3)
  await expect(body.locator('iframe[src*="pasted"]')).toHaveCount(0)
})

test('editing after a list keeps its iframe inside the item', async ({
  page,
}) => {
  await page.goto('/github/pagescms/fixture/main/file/html-editor')
  const body = page.getByRole('textbox', { name: 'HTML body', exact: true })
  await expect(body).toBeVisible()
  const source = page.getByRole('textbox', {
    name: 'HTML body source',
    exact: true,
  })
  const frame =
    '<iframe src="https://www.openstreetmap.org/export/embed.html" title="Paris"></iframe>'
  await page.getByRole('radio', { name: 'Source', exact: true }).click()
  await source.fill('<ul><li>' + frame + '</li></ul><p>after</p>')
  await page.getByRole('radio', { name: 'Editor', exact: true }).click()
  await expect(body.locator('li [data-editor-frame]')).toContainText('Paris')
  await body.getByText('after').click()
  await page.keyboard.type('updated')
  await page.getByRole('radio', { name: 'Source', exact: true }).click()
  await expect(source).toHaveValue(
    /<li>(?:<p>)?<iframe .*?<\/iframe>(?:<\/p>)?<\/li>/,
  )
  await expect(source).toContainText(frame)
})

test('cancelling the embed dialog clears the command and restores focus', async ({
  page,
}) => {
  await page.goto(url)
  const body = page.getByRole('textbox', { name: 'Body', exact: true })
  await body.getByText('Add your own embed below.').click()
  await page.keyboard.press(lineEnd)
  await page.keyboard.press('Enter')
  await page.keyboard.type('/embed')
  await page.getByText('Embed', { exact: true }).first().click()
  await page.getByRole('dialog').getByRole('textbox').press('Escape')
  await expect(body).toBeFocused()
  await expect(body).not.toContainText('/embed')
  await page.keyboard.type('ready')
  await expect(body).toContainText('ready')
})

test('disabled preview wraps the status under the title on mobile', async ({
  page,
}) => {
  await page.setViewportSize({ width: 375, height: 812 })
  await page.goto(url)
  const frame = page
    .locator('[data-editor-frame]')
    .filter({ hasText: 'Legacy widget' })
  const title = frame.getByText('Legacy widget')
  const status = frame.getByText('Preview disabled')
  await expect(status).toBeVisible()
  await page.evaluate(() => document.fonts.ready)
  const a = await title.boundingBox()
  const b = await status.boundingBox()
  expect(b!.y).toBeGreaterThan(a!.y)
  expect(Math.abs(b!.x - a!.x)).toBeLessThan(2)
})

test('keeps comments and exposes only the playback permission on Spotify previews', async ({
  page,
}) => {
  await page.goto(url)
  const body = page.getByRole('textbox', { name: 'Body', exact: true })
  await expect(body).toBeVisible()
  const source = page.getByRole('textbox', { name: 'Body source', exact: true })
  await page.getByRole('radio', { name: 'Source', exact: true }).click()
  const frame =
    '<iframe title="Playlist" src="https://open.spotify.com/embed/playlist/1234567890123456789012"></iframe>'
  await source.fill('<!-- route -->' + frame + '\n\nAfter')
  await page.getByRole('radio', { name: 'Editor', exact: true }).click()
  await expect(body.locator('iframe[title="Playlist"]')).toHaveAttribute(
    'allow',
    'encrypted-media',
  )
  await body.getByText('After').click()
  await page.keyboard.type('updated')
  await page.getByRole('radio', { name: 'Source', exact: true }).click()
  await expect(source).toContainText('<!-- route -->')
  await expect(source).toContainText(frame)
})

test('Escape dismisses the paste menu before the enclosing dialog', async ({
  page,
}) => {
  await page.goto(url)
  const body = page.getByRole('textbox', { name: 'Body', exact: true })
  await body.getByText('Add your own embed below.').waitFor()
  await body.evaluate((el) => {
    const dialog = document.createElement('dialog')
    dialog.style.width = '640px'
    document.body.appendChild(dialog)
    dialog.appendChild(el)
    dialog.showModal()
    // Dialog libraries listen in the document capture phase.
    document.addEventListener(
      'keydown',
      (e) => {
        if (e.key === 'Escape' && !e.defaultPrevented) dialog.close()
      },
      true,
    )
  })
  await body.getByText('Add your own embed below.').click()
  await page.keyboard.press(lineEnd)
  await page.keyboard.press('Enter')
  await pasteText(body, youtube)
  const dialog = page.getByRole('dialog')
  const menu = page.getByRole('group', { name: 'Embed', exact: true })
  await expect(menu).toBeVisible()
  await page.keyboard.press('ArrowDown')
  await expect(menu.getByRole('button', { name: 'Embed' })).toBeFocused()
  await page.keyboard.press('Escape')
  await expect(menu).toHaveCount(0)
  await expect(dialog).toBeVisible()
  await expect(body).toBeFocused()
  await page.keyboard.press('Escape')
  await expect(dialog).toHaveCount(0)
})

for (const html of [false, true]) {
  for (const mode of ['figure', 'copy', 'cut', 'cut across source mode']) {
    test(
      mode + ' preserves an existing embed in ' + (html ? 'HTML' : 'Markdown'),
      async ({ page }) => {
        await page.goto(
          html
            ? '/github/pagescms/fixture/main/file/html-editor'
            : '/github/pagescms/fixture/main/collection/posts/entry/content/posts/hello.md',
        )
        const name = html ? 'HTML body' : 'Body'
        const body = page.getByRole('textbox', { name, exact: true })
        await expect(body).toBeVisible()
        const source = page.getByRole('textbox', {
          name: name + ' source',
          exact: true,
        })
        const toggle = (label: string) =>
          page.getByRole('radio', { name: label, exact: true }).click()
        const frame = `<iframe title='Original' src="https://example.org/video"></iframe>`
        const original =
          mode === 'figure'
            ? '<figure>' + frame + '<figcaption>Caption</figcaption></figure>'
            : frame
        await toggle('Source')
        await source.fill('<p>Before</p>\n\n' + original + '\n\n<p>After</p>')
        await toggle('Editor')
        await body.getByText('After', { exact: true }).click()
        await page.keyboard.type('edited')
        if (mode !== 'figure') {
          await body.locator('[data-editor-frame]').click()
          await expect(body.locator('.ProseMirror-selectednode')).toHaveCount(1)
          const data = await page.evaluateHandle(() => new DataTransfer())
          const send = (type: string) =>
            body.evaluate(
              (el, args) => {
                const event = new ClipboardEvent(args.type, {
                  bubbles: true,
                  cancelable: true,
                  clipboardData: args.data,
                })
                el.dispatchEvent(event)
              },
              { type, data },
            )
          await send(mode === 'copy' ? 'copy' : 'cut')
          await expect(body.locator('[data-editor-frame]')).toHaveCount(
            mode === 'copy' ? 1 : 0,
          )
          if (mode === 'cut across source mode') {
            await toggle('Source')
            await expect(source).not.toContainText(frame)
            await toggle('Editor')
          }
          await body.getByText('Before', { exact: true }).click()
          await page.keyboard.press(lineEnd)
          await page.keyboard.press('Enter')
          await send('paste')
          await data.dispose()
        } else {
          page.once('dialog', (dialog) =>
            dialog.accept(
              dialog
                .defaultValue()
                .replace('Caption', 'Updated caption')
                .replace('</figure>', frame + '</figure>'),
            ),
          )
          await body.locator('figure').dblclick()
          await expect(body.getByText('Updated caption')).toBeVisible()
        }
        const count = mode === 'copy' ? 2 : 1
        await expect(body.locator('[data-editor-frame]')).toHaveCount(count)
        await expect(body.locator('iframe')).toHaveCount(0)
        await toggle('Source')
        await expect(source).toContainText(
          original.replace('Caption', 'Updated caption'),
        )
        expect((await source.textContent())?.split(frame)).toHaveLength(
          count + 1,
        )
        await expect(source).toContainText('edited')
        await expect(source).not.toContainText('&lt;iframe')
      },
    )
  }
}
