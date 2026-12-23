import { expect, test } from './test'

for (const width of [1280, 390]) {
  test(
    'color picker saves hex and opacity at ' + width + 'px',
    async ({ page }) => {
      await page.setViewportSize({ width, height: 820 })
      await page.goto('/github/pagescms/fixture/main/file/theme')
      const primary = page.getByRole('textbox', { name: 'Primary color' })
      const accent = page.getByRole('textbox', { name: 'Accent color' })
      await expect(primary).toHaveValue('#156082')
      await expect(
        page.getByRole('button', { name: 'Choose color for Background' }),
      ).toBeDisabled()
      await page
        .getByRole('button', { name: 'Choose color for Accent color' })
        .click()
      const popup = page.getByRole('dialog', {
        name: 'Choose color for Accent color',
      })
      await expect(popup).toBeVisible()
      await expect(popup.getByRole('slider')).toHaveCount(3)
      await popup.getByRole('button', { name: '#10B981' }).click()
      await expect(accent).toHaveValue('#10B981')
      await popup.getByRole('slider').last().press('ArrowLeft')
      await expect(accent).toHaveValue(/^#10B981[0-9A-F]{2}$/)
      await page.keyboard.press('Escape')
      await page
        .getByRole('button', { name: 'Choose color for Primary color' })
        .click()
      await expect(page.getByRole('dialog').getByRole('slider')).toHaveCount(2)
      await page.keyboard.press('Escape')
      await primary.fill('#FF00AA80')
      const save = page.getByRole('button', { name: 'Save', exact: true })
      await save.click()
      await expect(primary).toHaveAttribute('aria-invalid', 'true')
      await primary.fill('#fa1245')
      await accent.fill('#aabbcc80')
      await save.click()
      await expect(page.getByText('File saved', { exact: true })).toBeVisible()
      await page.reload()
      await expect(primary).toHaveValue('#FA1245')
      await expect(accent).toHaveValue('#AABBCC80')
    },
  )
}

test('screen sampling handles cancellation and updates only the selected field', async ({
  page,
}) => {
  await page.addInitScript(() => {
    let cancelled = false
    Object.defineProperty(window, 'EyeDropper', {
      value: class {
        async open() {
          if (cancelled) return { sRGBHex: '#00bead' }
          cancelled = true
          throw new DOMException('Cancelled', 'AbortError')
        }
      },
      configurable: true,
    })
  })
  await page.goto('/github/pagescms/fixture/main/file/theme')
  const sample = page.getByRole('button', { name: 'Pick color from screen' })
  await expect(sample).toHaveCount(2)
  const primary = page.getByRole('textbox', { name: 'Primary color' })
  await sample.first().click()
  await expect(primary).toHaveValue('#156082')
  await sample.first().click()
  await expect(primary).toHaveValue('#00BEAD')
  await expect(page.getByRole('textbox', { name: 'Accent color' })).toHaveValue(
    '#8352DC',
  )
})

test('hides screen sampling when the browser lacks an eyedropper', async ({
  page,
}) => {
  await page.addInitScript(() => {
    Reflect.deleteProperty(window, 'EyeDropper')
  })
  await page.goto('/github/pagescms/fixture/main/file/theme')
  await expect(
    page.getByRole('textbox', { name: 'Primary color' }),
  ).toHaveValue('#156082')
  await expect(
    page.getByRole('button', { name: 'Pick color from screen' }),
  ).toHaveCount(0)
})

for (const width of [1280, 390]) {
  test(
    'display changes preserve storage and convert edits at ' + width + 'px',
    async ({ page }) => {
      await page.setViewportSize({ width, height: 820 })
      await page.goto('/github/pagescms/fixture/main/file/palette')
      const brand = page.getByRole('textbox', { name: 'Brand color' })
      const format = page.getByRole('combobox', {
        name: 'Display format for Brand color',
      })
      const save = page.getByRole('button', { name: 'Save', exact: true })
      const original = 'oklch(60% 0.15 210 / 50%)'
      await expect(brand).toHaveValue(original)
      for (const name of ['RGB', 'HSV', 'OKLAB', 'HSL', 'OKLCH', 'HEX']) {
        await format.click()
        await page.getByRole('option', { name, exact: true }).click()
        if (name === 'OKLCH') await expect(brand).toHaveValue(original)
        else
          await expect(brand).toHaveValue(
            name === 'HEX'
              ? /^#[A-F0-9]{6}80$/
              : new RegExp('^' + name.toLowerCase() + '[(]'),
          )
        await expect(save).toBeDisabled()
      }
      await page
        .getByRole('button', { name: 'Choose color for Brand color' })
        .click()
      await page.getByRole('button', { name: 'rgb(0 0 255 / 50%)' }).click()
      await page.keyboard.press('Escape')
      await expect(brand).toHaveValue('#0000FF80')
      const text = page.getByRole('textbox', { name: 'Text color' })
      await text.fill('#00FF00')
      const saving = page.waitForRequest(
        (request) =>
          request.url().endsWith('/api/entries/structured') &&
          request.method() === 'PATCH',
      )
      await save.click()
      const content = (await saving).postDataJSON().content
      expect(content.brand).toMatch(/^oklch\(.+ \/ 0\.5\)$/)
      expect(content.text).toBe('hsl(120 100% 50%)')
      await expect(page.getByText('File saved', { exact: true })).toBeVisible()
      await page.reload()
      await expect(brand).toHaveValue(content.brand)
      await expect(format).toHaveText('OKLCH')
      await format.click()
      await page.getByRole('option', { name: 'RGB', exact: true }).click()
      await brand.fill('rgba(255, 0, 0, 0.25)')
      await brand.blur()
      await expect(brand).toHaveValue('rgb(255 0 0 / 0.25)')
    },
  )
}
