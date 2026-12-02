import { expect, test } from './test'

test('collection columns use a defined name field or fall back to filenames', async ({
  page,
}) => {
  const project = '/github/pagescms/fixture/main'
  await page.goto(`${project}/configuration`)
  await page.getByRole('textbox', { name: 'Configuration', exact: true }).fill(`
content:
  - name: vendors
    label: Vendors
    type: collection
    path: content/vendors
    format: json
    filename: "{fields.slug}.json"
    view:
      primary: name
      fields: [name, slug]
    fields:
      - { name: name, label: Name, type: string, required: true }
      - { name: slug, label: Slug, type: string, required: true }
  - name: vendor-files
    label: Vendor files
    type: collection
    path: content/vendors
    format: json
    view:
      primary: name
      fields: [name]
    fields:
      - { name: slug, label: Slug, type: string }
`)
  await page.getByRole('button', { name: 'Save', exact: true }).click()
  await expect(
    page.getByText('Configuration saved', { exact: true }),
  ).toBeVisible()

  const vendors = `${project}/collection/vendors`
  for (const [name, slug] of [
    ['Acme Trailers', 'acme-trailers'],
    ['Zeta Rentals', 'a-zeta-rentals'],
  ]) {
    await page.goto(vendors)
    await page.getByRole('link', { name: 'New entry', exact: true }).click()
    await page.getByRole('textbox', { name: 'Name', exact: true }).fill(name)
    await page.getByRole('textbox', { name: 'Slug', exact: true }).fill(slug)
    await page
      .getByRole('button', { name: 'Create entry', exact: true })
      .click()
    await expect(page.getByText('File created', { exact: true })).toBeVisible()
  }

  await page.goto(vendors)
  const firstColumn = page.getByRole('table').locator('tbody tr td:first-child')
  // The field and filename order differ, so this also verifies sorting.
  await expect(firstColumn).toHaveText(['Acme Trailers', 'Zeta Rentals'])
  await expect(
    page.getByRole('table').getByRole('link', { name: 'Acme Trailers' }),
  ).toHaveAttribute(
    'href',
    `${vendors}/entry/content/vendors/acme-trailers.json`,
  )

  await page.goto(`${project}/collection/vendor-files`)
  await expect(firstColumn).toHaveText([
    'a-zeta-rentals.json',
    'acme-trailers.json',
  ])
})
