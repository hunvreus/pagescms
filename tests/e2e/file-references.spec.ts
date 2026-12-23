import { readFile } from 'node:fs/promises'
import { expect, test } from './test'

for (const width of [1280, 390]) {
  test(
    'single-file references search and save row keys at ' + width + 'px',
    async ({ page }) => {
      await page.setViewportSize({ width, height: 900 })
      await page.goto('/github/pagescms/fixture/main/file/topic-picker')
      const topic = page.getByRole('combobox', { name: 'Featured topic' })
      await expect(topic).toHaveValue('Good')
      const search = page.waitForRequest(
        (request) =>
          request.url().endsWith('/api/references') &&
          request.postDataJSON().query === 'Flu',
      )
      await topic.fill('Flu')
      await search
      await page.getByRole('option', { name: 'Fluffy', exact: true }).click()
      await expect(topic).toHaveValue('Fluffy')
      const more = page.getByRole('combobox', { name: 'More topics' })
      await more.click()
      await page.getByRole('option', { name: 'Fluffy', exact: true }).click()
      await more.press('Escape')
      const saving = page.waitForRequest(
        (request) =>
          request.url().endsWith('/api/entries/structured') &&
          request.method() === 'PATCH',
      )
      await page.getByRole('button', { name: 'Save', exact: true }).click()
      expect((await saving).postDataJSON().content).toEqual({
        topic: 't-2',
        more: ['Good', 'Fluffy'],
      })
      await expect(page.getByText('File saved', { exact: true })).toBeVisible()
      await page.reload()
      await expect(topic).toHaveValue('Fluffy')
      await expect(
        more.locator('..').locator('[data-slot="combobox-chip"]'),
      ).toHaveText(['Good', 'Fluffy'])
    },
  )
}

test('duplicate row keys explain the failure and preserve the saved value', async ({
  page,
  request,
}) => {
  await page.goto('/github/pagescms/fixture/main/file/topic-picker')
  const topic = page.getByRole('combobox', { name: 'Featured topic' })
  await expect(topic).toHaveValue('Good')
  const changed = await request.patch('/api/entries/structured', {
    headers: {
      origin: new URL(page.url()).origin,
      'x-pagescms-account': 'playwright-user',
    },
    data: {
      owner: 'pagescms',
      repo: 'fixture',
      branch: 'main',
      name: 'topic-list',
      path: 'content/topics.json',
      sha: 'topic-list-1',
      content: [
        { id: 't-1', category: 'Good' },
        { id: 't-1', category: 'Fluffy' },
      ],
    },
  })
  await expect(changed).toBeOK()
  await page.reload()
  await expect(page.getByText(/rows 1 and 2 have the same value/)).toBeVisible()
  await expect(topic).toHaveValue('t-1')
  await expect(
    page.getByRole('button', { name: 'Save', exact: true }),
  ).toBeDisabled()
})

test('searching the same list reuses the authorized file', async ({ page }) => {
  const metrics = process.env.PAGESCMS_E2E_GITHUB_METRICS_PATH
  if (!metrics) throw new Error('GitHub fixture metrics path is required')
  // Other workers write to fixture and invalidate its reads during this test.
  const repo = 'private-performance-fixture'
  const count = async () =>
    (await readFile(metrics, 'utf8'))
      .split('\n')
      .filter(
        (line) =>
          line.includes('/repositories/4/contents/content/topics.json') ||
          line.includes(`/repos/pagescms/${repo}/contents/content/topics.json`),
      ).length
  await page.goto(`/github/pagescms/${repo}/main/file/topic-picker`)
  const topic = page.getByRole('combobox', { name: 'Featured topic' })
  await expect(topic).toHaveValue('Good')
  const more = page.getByRole('combobox', { name: 'More topics' })
  await expect(
    more.locator('..').locator('[data-slot="combobox-chip"]'),
  ).toHaveText(['Good'])
  const initial = await count()
  for (const query of ['Flu', 'Fluf', 'Fluffy']) {
    const ready = page.waitForResponse(
      (r) =>
        r.url().endsWith('/api/references') &&
        r.request().postDataJSON().query === query,
    )
    await topic.fill(query)
    expect((await ready).ok()).toBe(true)
  }
  await expect(
    page.getByRole('option', { name: 'Fluffy', exact: true }),
  ).toBeVisible()
  const searched = await count()
  expect(initial).toBeGreaterThan(0)
  expect(searched).toBe(initial)
})

test('a collection reference saves the basename and reloads the primary label', async ({
  page,
}) => {
  await page.goto('/github/pagescms/fixture/main/file/post-picker')
  const post = page.getByRole('combobox', { name: 'Featured post' })
  await expect(post).toHaveValue('Hello world')
  await post.fill('unchanged')
  await page
    .getByRole('option', { name: 'Unchanged rich text', exact: true })
    .click()
  const saving = page.waitForRequest(
    (r) =>
      r.url().endsWith('/api/entries/structured') && r.method() === 'PATCH',
  )
  await page.getByRole('button', { name: 'Save', exact: true }).click()
  expect((await saving).postDataJSON().content).toEqual({ post: 'unchanged' })
  await expect(page.getByText('File saved', { exact: true })).toBeVisible()
  await page.reload()
  await expect(post).toHaveValue('Unchanged rich text')
})
