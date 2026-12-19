import { expect, test } from './test'

const href = '/github/pagescms/fixture/main/file/date-controls'
for (const timezoneId of [
  'Asia/Singapore',
  'America/New_York',
  'Europe/Paris',
  'Asia/Kathmandu',
  'Australia/Lord_Howe',
  'Pacific/Auckland',
  'America/Los_Angeles',
  'UTC',
]) {
  test.describe(timezoneId, () => {
    test.use({ timezoneId })
    test('unrelated edits preserve both occurrences of a repeated time', async ({
      page,
    }) => {
      await page.goto(href)
      const check = async () => {
        for (const [name, offset] of [
          ['published', '+01:00'],
          ['other', '+02:00'],
        ]) {
          const row = page.locator('[data-field-path="' + name + '"]')
          await expect(row.locator('input')).toHaveValue('2026-10-25T02:30:45')
          await expect(
            row.getByRole('button', { name: 'UTC' + offset }),
          ).toHaveAttribute('aria-pressed', 'true')
        }
        await expect(page.getByLabel('Floating', { exact: true })).toHaveValue(
          '2026-03-29T02:30',
        )
        await expect(page.getByLabel('Legacy', { exact: true })).toHaveValue(
          '2026-05-12T00:00',
        )
        await expect(page.getByLabel('Precise', { exact: true })).toHaveValue(
          '2026-04-17T13:41:33',
        )
        await expect(page.getByLabel('Missing', { exact: true })).toHaveValue(
          '',
        )
      }
      await check()
      await page.getByLabel('Title', { exact: true }).fill('After')
      await page.getByRole('button', { name: 'Save', exact: true }).click()
      await expect(page.getByText('File saved', { exact: true })).toBeVisible()
      await page.reload()
      await expect(page.getByLabel('Title', { exact: true })).toHaveValue(
        'After',
      )
      await check()
    })
  })
}
test('rejects gaps, requires a fold choice, and persists the selected instant', async ({
  page,
}) => {
  await page.goto(href)
  const published = page.getByLabel('Published', { exact: true })
  const save = page.getByRole('button', { name: 'Save', exact: true })
  await published.fill('2026-03-29T02:30')
  await expect(page.getByText(/does not exist/)).toBeVisible()
  await save.click()
  await expect(page.getByText(/skipped hour/)).toBeVisible()
  await published.fill('2026-10-25T02:15')
  await expect(page.getByText(/occurs twice/)).toBeVisible()
  const earlier = page
    .locator('[data-field-path="published"]')
    .getByRole('button', { name: 'UTC+02:00' })
  await earlier.click()
  await save.click()
  await expect(page.getByText('File saved', { exact: true })).toBeVisible()
  await page.reload()
  await expect(published).toHaveValue('2026-10-25T02:15')
  await expect(earlier).toHaveAttribute('aria-pressed', 'true')
})

test('a draft survives a browser timezone change and keeps the explicitly selected offset', async ({
  page,
}) => {
  const session = await page.context().newCDPSession(page)
  await session.send('Emulation.setTimezoneOverride', {
    timezoneId: 'Europe/Paris',
  })
  await page.goto(href)
  const input = page.getByLabel('Published', { exact: true })
  await input.fill('2026-10-25T02:10')
  const later = page
    .locator('[data-field-path="published"]')
    .getByRole('button', { name: 'UTC+01:00' })
  await later.click()
  await expect(later).toHaveAttribute('aria-pressed', 'true')
  await session.send('Emulation.setTimezoneOverride', {
    timezoneId: 'Asia/Singapore',
  })
  await page.getByLabel('Title', { exact: true }).fill('After travelling')
  await page.getByRole('button', { name: 'Save', exact: true }).click()
  await expect(page.getByText('File saved', { exact: true })).toBeVisible()
  await page.reload()
  await expect(input).toHaveValue('2026-10-25T02:10')
  await expect(later).toHaveAttribute('aria-pressed', 'true')
})
