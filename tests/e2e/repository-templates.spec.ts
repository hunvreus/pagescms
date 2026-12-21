import { expect, test } from './test'

test('sign-in keeps the selected template as the return destination', async ({
  page,
}) => {
  await page.context().clearCookies()
  await page.goto('/?template=nextjs-blog')
  await expect(page).toHaveURL(/sign-in\?redirect=/)
  expect(new URL(page.url()).searchParams.get('redirect')).toBe(
    '/?template=nextjs-blog',
  )
})

test('a template link opens a form and only confirmation requests a copy', async ({
  page,
}) => {
  const copies: unknown[] = []
  await page.route('**/api/repositories', async (route) => {
    if (route.request().method() !== 'POST') return route.continue()
    copies.push(route.request().postDataJSON())
    await route.fulfill({
      json: { owner: 'pagescms', repo: 'fixture', defaultBranch: 'main' },
    })
  })
  await page.goto('/?template=astro-blog')
  const dialog = page.getByRole('dialog', { name: 'Create your site' })
  await expect(dialog).toHaveAccessibleDescription(/new GitHub repository/)
  await expect(dialog.getByText(/new GitHub repository/)).toBeInViewport()
  const visibility = dialog.getByRole('switch', {
    name: 'Make this repository private',
  })
  await expect(visibility).toBeChecked()
  await expect(visibility).toHaveAccessibleDescription('')
  await expect(dialog.getByRole('textbox')).toHaveValue('astro-blog')
  await expect(
    dialog.getByRole('link', {
      name: 'See Astro template on GitHub',
      exact: true,
    }),
  ).toHaveAttribute('href', 'https://github.com/pagescms/astro-blog-template')
  await page.keyboard.press('Escape')
  await expect(page).toHaveURL('/')
  await expect(dialog).toHaveCount(0)
  await page.reload()
  const browse = page.getByRole('button', { name: 'Browse templates' })
  await expect(browse).toBeEnabled()
  await expect(page.getByRole('dialog')).toHaveCount(0)
  await browse.click()
  const group = dialog.getByRole('radiogroup', { name: 'Template' })
  await expect(group.getByRole('radio')).toHaveCount(12)
  await expect(group.getByRole('radio', { name: /Astro/ })).toBeChecked()
  const next = dialog.getByRole('button', { name: 'Next templates' })
  await next.click()
  await expect(group.getByText('Next.js')).toBeInViewport({ ratio: 1 })
  await next.click()
  await expect(group.getByText('VitePress')).toBeInViewport({ ratio: 1 })
  await group.getByText('VitePress').click()
  await expect(group.getByRole('radio', { name: /VitePress/ })).toBeChecked()
  await expect(dialog.getByRole('textbox')).toHaveValue('vitepress-docs')
  await dialog.getByRole('textbox').fill('fixture')
  expect(copies).toHaveLength(0)
  await dialog.getByRole('button', { name: 'Create site' }).click()
  await expect(page).toHaveURL('/github/pagescms/fixture/main')
  await expect(
    page.getByRole('link', { name: 'Posts', exact: true }).first(),
  ).toBeVisible()
  expect(copies).toEqual([
    expect.objectContaining({
      template: 'pagescms/vitepress-docs-template',
      name: 'fixture',
      private: true,
    }),
  ])
})

test('mobile setup carries only a known template through GitHub App installation', async ({
  page,
}) => {
  await page.setViewportSize({ width: 375, height: 812 })
  await page.route('**/api/dashboard', async (route) => {
    const response = await route.fetch()
    await route.fulfill({
      response,
      json: { ...(await response.json()), accounts: [] },
    })
  })
  await page.goto('/?template=zola-blog')
  const install = page.getByRole('link', { name: 'Install GitHub App' })
  await expect(install).toHaveAttribute(
    'href',
    '/api/github-app/install?template=zola-blog',
  )
  const response = await page.request.get(
    (await install.getAttribute('href'))!,
    { maxRedirects: 0 },
  )
  const state = new URL(response.headers().location).searchParams.get('state')
  expect(state).toBe('template-zola-blog')
  await page.unroute('**/api/dashboard')
  await page.goto(`/?installation_id=1&setup_action=install&state=${state}`)
  await expect(page.getByRole('dialog').getByRole('textbox')).toHaveValue(
    'zola-blog',
  )
  const group = page.getByRole('radiogroup')
  await expect(group.getByText('Zola')).toBeInViewport({ ratio: 1 })
  await expect(group.getByRole('radio', { name: /Zola/ })).toBeChecked()
  await page.keyboard.press('Escape')
  await expect(page.getByRole('dialog')).toHaveCount(0)
  await page.reload()
  await expect(
    page.getByRole('button', { name: 'Browse templates' }),
  ).toBeEnabled()
  await expect(page.getByRole('dialog')).toHaveCount(0)
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= innerWidth,
    ),
  ).toBe(true)
  await page.goto('/?template=unknown')
  await expect(
    page.getByRole('button', { name: 'Browse templates' }),
  ).toBeEnabled()
  await expect(page.getByRole('dialog')).toHaveCount(0)
})

test('reconnecting GitHub returns to the selected template', async ({
  page,
}) => {
  await page.route('**/api/dashboard', (route) =>
    route.fulfill({
      status: 403,
      json: { code: 'github_reconnect_required' },
    }),
  )
  await page.route('**/api/auth/link-social', (route) => {
    const { callbackURL, errorCallbackURL } = route.request().postDataJSON()
    expect(callbackURL).toBe('/?template=hugo-blog')
    expect(errorCallbackURL).toBe('/?githubReconnect=true&template=hugo-blog')
    return route.fulfill({ json: { url: callbackURL, redirect: false } })
  })
  await page.goto('/?template=hugo-blog')
  const reconnect = page.getByRole('button', { name: 'Reconnect GitHub' })
  await expect(reconnect).toBeEnabled()
  await page.unroute('**/api/dashboard')
  await reconnect.click()
  await expect(page.getByRole('dialog').getByRole('textbox')).toHaveValue(
    'hugo-blog',
  )
})

test('the picker waits for account access and keeps the form open on a failed copy', async ({
  page,
}) => {
  await page.setViewportSize({ width: 375, height: 812 })
  let release!: () => void
  const held = new Promise<void>((resolve) => {
    release = resolve
  })
  await page.route('**/api/dashboard', async (route) => {
    await held
    await route.continue()
  })
  await page.route('**/api/repositories', (route) =>
    route.fulfill({ status: 500, json: {} }),
  )
  await page.goto('/?template=jekyll-blog')
  try {
    await expect(
      page.getByRole('button', { name: 'Browse templates' }),
    ).toBeDisabled()
    await expect(page.getByRole('dialog')).toHaveCount(0)
  } finally {
    release()
  }
  const dialog = page.getByRole('dialog')
  await dialog.getByRole('textbox').fill('my-blog')
  await dialog.getByRole('button', { name: 'Create site' }).click()
  await expect(
    dialog.getByRole('button', { name: 'Create site' }),
  ).toBeEnabled()
  await expect(dialog.getByRole('textbox')).toHaveValue('my-blog')
  await expect(page).toHaveURL('/?template=jekyll-blog')
})

test('an email user connects GitHub and returns to their template', async ({
  page,
}) => {
  // The isolated server has no live GitHub OAuth provider.
  await page.route('**/api/session', async (route) => {
    const response = await route.fetch()
    const data = await response.json()
    await route.fulfill({
      response,
      json: { ...data, methods: { ...data.methods, github: true } },
    })
  })
  await page.route('**/api/dashboard', async (route) => {
    const response = await route.fetch()
    const data = await response.json()
    await route.fulfill({
      response,
      json: { ...data, githubConnected: false, accounts: [] },
    })
  })
  let retry = false
  await page.route('**/api/auth/link-social', async (route) => {
    const { callbackURL, errorCallbackURL } = route.request().postDataJSON()
    expect(callbackURL).toBe('/?template=nuxt-blog')
    expect(errorCallbackURL).toBe('/?template=nuxt-blog&githubConnect=true')
    if (!retry) {
      retry = true
      return route.fulfill({
        json: {
          url: errorCallbackURL + '&error=email_does_not_match',
          redirect: false,
        },
      })
    }
    await page.unroute('**/api/dashboard')
    return route.fulfill({ json: { url: callbackURL, redirect: false } })
  })
  await page.goto('/?template=nuxt-blog')
  const connect = page.getByRole('button', { name: 'Connect GitHub' })
  await connect.click()
  const help = page.getByRole('alert').getByRole('link', { name: 'Learn more' })
  await expect(help).toHaveAttribute(
    'href',
    'https://pagescms.org/docs/guides/connect-github/',
  )
  await connect.click()
  await expect(page.getByRole('dialog').getByRole('textbox')).toHaveValue(
    'nuxt-blog',
  )
})

test('collaborator-only accounts are excluded from copy destinations', async ({
  page,
}) => {
  await page.route('**/api/dashboard', async (route) => {
    const response = await route.fetch()
    const data = await response.json()
    const collaborator = {
      ...data.accounts[0],
      login: 'guest-org',
      installationId: 8,
      collaboratorOnly: true,
    }
    await route.fulfill({
      response,
      json: { ...data, accounts: [collaborator, ...data.accounts] },
    })
  })
  await page.goto('/?template=eleventy-blog')
  const dialog = page.getByRole('dialog')
  await dialog
    .getByRole('button', { name: 'Account pagescms', exact: true })
    .click()
  await expect(page.getByRole('menuitem', { name: /pagescms/ })).toBeVisible()
  await expect(page.getByRole('menuitem', { name: /guest-org/ })).toHaveCount(0)
})

test('changing a template keeps a custom name until the dialog closes', async ({
  page,
}) => {
  await page.setViewportSize({ width: 375, height: 667 })
  await page.goto('/?template=nextjs-blog')
  const dialog = page.getByRole('dialog')
  const name = dialog.getByRole('textbox', { name: 'Name', exact: true })
  await expect(name).toHaveAccessibleDescription(
    /unique within the selected account/,
  )
  await expect(name).toHaveValue('nextjs-blog')
  await dialog.getByRole('radio', { name: /Next.js/ }).press('ArrowRight')
  await expect(name).toHaveValue('nuxt-blog')
  await name.fill('my-site')
  await dialog.getByRole('button', { name: 'Next templates' }).click()
  await expect(dialog.getByText('Docusaurus', { exact: true })).toBeInViewport({
    ratio: 1,
  })
  await dialog.getByText('Docusaurus', { exact: true }).click()
  await expect(name).toHaveValue('my-site')
  await expect(page).toHaveURL('/?template=docusaurus-docs')
  await page.keyboard.press('Escape')
  await expect(dialog).toHaveCount(0)
  await expect(page).toHaveURL('/')
  const browse = page.getByRole('button', { name: 'Browse templates' })
  await expect(browse).toBeFocused()
  await browse.press('Enter')
  await expect(dialog.getByRole('radio', { name: /Astro/ })).toBeFocused()
  await expect(name).toHaveValue('astro-blog')
})

test('retains explicit public visibility through template changes and creation errors', async ({
  page,
}) => {
  await page.setViewportSize({ width: 375, height: 667 })
  let release!: () => void
  const held = new Promise<void>((resolve) => {
    release = resolve
  })
  const requests: unknown[] = []
  await page.route('**/api/repositories', async (route) => {
    if (route.request().method() !== 'POST') return route.continue()
    requests.push(route.request().postDataJSON())
    await held
    await route.fulfill({
      status: 409,
      json: {
        code: 'operation_error',
        message: 'A repository with this name already exists in this account.',
      },
    })
  })
  await page.goto('/?template=zola-blog')
  const dialog = page.getByRole('dialog')
  const submit = dialog.getByRole('button', { name: 'Create site' })
  const name = dialog.getByRole('textbox')
  await name.fill('My blog')
  await expect(name).toHaveAccessibleDescription(/Spaces/)
  await expect(submit).toBeDisabled()
  await name.fill('reserved.git')
  await expect(name).toHaveAccessibleDescription(/.git suffix/)
  await name.fill('my-site')
  const visibility = dialog.getByRole('switch', {
    name: 'Make this repository private',
  })
  await visibility.click()
  await dialog.getByText('Gatsby', { exact: true }).click()
  await expect(page).toHaveURL('/?template=gatsby-blog')
  await expect(visibility).not.toBeChecked()
  try {
    await submit.click()
    await expect(visibility).toBeDisabled()
    await expect(submit).toBeDisabled()
    await expect(dialog.getByRole('button', { name: 'Close' })).toHaveCount(0)
    await page.keyboard.press('Escape')
    await page.mouse.click(2, 2)
    await expect(dialog).toBeVisible()
    await expect(page).toHaveURL('/?template=gatsby-blog')
    await expect.poll(() => requests.length).toBe(1)
    expect(requests[0]).toMatchObject({
      private: false,
      name: 'my-site',
      template: 'pagescms/gatsby-blog-template',
    })
  } finally {
    release()
  }
  await expect(name).toHaveAccessibleDescription(/already taken/)
  await expect(submit).toBeDisabled()
  await expect(visibility).not.toBeChecked()
  await name.fill('my-other-site')
  await expect(submit).toBeEnabled()
  await page.keyboard.press('Escape')
  await expect(dialog).toHaveCount(0)
})

test('explains missing permissions and lets users choose another account', async ({
  page,
}) => {
  await page.route('**/api/dashboard', async (route) => {
    const response = await route.fetch()
    const data = await response.json()
    const account = { ...data.accounts[0], canCreateRepositories: false }
    await route.fulfill({
      response,
      json: {
        ...data,
        accounts: [
          account,
          {
            ...account,
            installationId: 5,
            login: 'studio',
            canCreateRepositories: true,
          },
        ],
      },
    })
  })
  await page.goto('/?template=astro-blog')
  const dialog = page.getByRole('dialog')
  const submit = dialog.getByRole('button', { name: 'Create site' })
  await expect(submit).toBeDisabled()
  await expect(dialog.getByText(/GitHub App can’t create/)).toBeVisible()
  await dialog.getByRole('button', { name: 'Account pagescms' }).click()
  await page.getByRole('menuitem', { name: /studio/ }).click()
  await expect(dialog.getByText(/GitHub App can’t create/)).toHaveCount(0)
  await expect(submit).toBeEnabled()
})
