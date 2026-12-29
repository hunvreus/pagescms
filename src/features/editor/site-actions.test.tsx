import { renderToStaticMarkup } from 'react-dom/server'
import { expect, it, vi } from 'vitest'
import { SiteActions, SiteContext, fieldBindings } from './site-actions'
import { TestI18n } from '#/i18n/test-provider'
import type { ClientSlotProps } from '#/plugins/client'

const provider = vi.hoisted(() => ({
  render: vi.fn((props: ClientSlotProps['entryActions']) =>
    props.renderPageActions(),
  ),
}))
vi.mock('#/features/plugins/ui-slot', () => ({
  EntryActions: (props: ClientSlotProps['entryActions']) =>
    provider.render(props),
}))
const project = {
  owner: 'pagescms',
  repo: 'Test',
  branch: 'site-preview',
  accountId: 'u',
  config: {
    settings: {
      site: {
        branches: {
          'site-preview': {
            url: 'http://localhost:4319',
            environment: 'preview',
          },
        },
      },
    },
    content: [
      {
        name: 'plain',
        type: 'file',
        path: 'plain.md',
        fields: [{ name: 'title', preview: 'h1' }],
      },
      {
        name: 'excluded',
        type: 'file',
        path: 'excluded.md',
        site: { path: '/excluded/', menu: false },
      },
      {
        name: 'about',
        type: 'file',
        path: 'about.md',
        site: { path: '/about/' },
      },
      {
        name: 'posts',
        type: 'collection',
        path: 'posts',
        site: {
          path: '/blog/{fields.slug}/',
          template: '/blog/example/',
        },
        fields: [{ name: 'title', type: 'string', preview: 'h1' }],
      },
    ],
  },
}
function render(name: string, revision?: string, raw = false) {
  return renderToStaticMarkup(
    <TestI18n>
      <SiteContext value={project}>
        <SiteActions
          raw={raw}
          panel={null}
          name={name}
          file="posts/hello.md"
          revision={revision}
          saved={{ slug: 'hello' }}
          draft={{ title: 'New title', slug: 'world' }}
        />
      </SiteContext>
    </TestI18n>,
  )
}
it('uses the saved path for Open page while previewing edits', () => {
  render('about', 'saved')
  expect(provider.render.mock.calls.at(-1)?.[0].path).toBe('/about/')
  const post = render('posts', 'saved')
  expect(provider.render.mock.calls.at(-1)?.[0].path).toBe('/blog/hello/')
  expect(post).toContain('aria-label="Open page"')
  expect(post).toContain('href="http://localhost:4319/blog/hello/"')
  expect(post).not.toContain('aria-haspopup')
  expect(post).not.toContain('title="Open page"')
  expect(post).not.toContain('world')
  expect(provider.render.mock.calls.at(-1)?.[0].bindings[0]?.value).toBe(
    'New title',
  )
})
it('retains the template across a save', () => {
  render('posts', 'saved')
  expect(provider.render.mock.calls.at(-1)?.[0].template).toBe('/blog/example/')
  const post = render('posts')
  expect(post).not.toContain('href=')
  expect(provider.render.mock.calls.at(-1)?.[0].template).toBe('/blog/example/')
})
it.each(['about', 'posts'])(
  'enables a mapped %s without explicit menu configuration',
  (name) => {
    render(name, 'saved')
    expect(provider.render.mock.calls.at(-1)?.[0]).toMatchObject({
      menu: true,
      menuExplicit: false,
    })
  },
)
it('keeps the saved page link when the menu is disabled', () => {
  expect(render('excluded', 'saved')).toContain(
    'href="http://localhost:4319/excluded/"',
  )
  expect(provider.render.mock.calls.at(-1)?.[0].menu).toBe(false)
})
it('preserves the edit fragment on a direct page link beside Preview', () => {
  provider.render.mockImplementationOnce((props) =>
    props.renderPageActions({
      fragment: 'pagescms-edit=editor',
      preview: { label: 'Preview', open: false, toggle: vi.fn() },
    }),
  )
  const markup = render('posts', 'saved')
  expect(markup).toContain(
    'href="http://localhost:4319/blog/hello/#pagescms-edit=editor"',
  )
  expect(markup).toContain('aria-label="Preview"')
  expect(markup).not.toContain('aria-haspopup')
})
it.each([
  ['success', 'green'],
  ['pending', 'amber'],
  ['failure', 'red'],
] as const)(
  'keeps Preview and the page link visible with %s status',
  (state, color) => {
    provider.render.mockImplementationOnce((props) =>
      props.renderPageActions({
        preview: { label: 'Preview', open: true, toggle: vi.fn() },
        status: { state, label: 'Status text' },
      }),
    )
    const markup = render('posts', 'saved')
    expect(markup.match(/<button /g)).toHaveLength(2)
    expect(markup).toContain('Website · Status text')
    expect(markup).toContain('bg-' + color + '-500')
    expect(markup).toContain('aria-pressed="true"')
    expect(markup).not.toContain('data-variant="default"')
    expect(markup).toContain('aria-pressed:bg-muted')
    expect(markup).not.toContain('-rotate-45')
    expect(markup).toContain('href="http://localhost:4319/blog/hello/"')
    expect(provider.render.mock.calls.at(-1)?.[0].environment).toBe('preview')
    expect(markup).toContain('aria-haspopup="menu"')
  },
)
it('infers bindings and limits draft data to explicitly configured fields', () => {
  const result = fieldBindings(
    [
      { name: 'title', preview: 'h1' },
      { name: 'body', type: 'rich-text', preview: '.body' },
      { name: 'cover', type: 'image', preview: '.cover' },
      { name: 'private' },
      { name: 'tags', list: true, preview: '.tags' },
      { name: 'author', type: 'object', preview: '.author' },
    ],
    { title: 'edited', body: 'Hello', cover: '/img.jpg', private: 'secret' },
  )
  expect(result.map((r) => r.bind)).toEqual(['text', 'html', 'src'])
  expect(JSON.stringify(result)).not.toContain('secret')
})

it('keeps the preview toggle alongside the website menu', () => {
  provider.render.mockImplementationOnce((props) =>
    props.renderPageActions({
      preview: { label: 'Preview', open: false, toggle: vi.fn() },
      status: {
        state: 'success',
        label: 'Deployed',
        logs: {
          label: 'View logs',
          href: 'https://github.com/pagescms/Test/actions/runs/12',
        },
      },
    }),
  )
  const markup = render('posts', 'saved')
  expect(markup.match(/<button /g)).toHaveLength(2)
  expect(markup).toContain('aria-haspopup="menu"')
  expect(markup).toContain('aria-pressed="false"')
  expect(markup).not.toContain('data-variant="default"')
})

it('exposes an unconfigured editor to plugins without a link or draft data', () => {
  expect(render('plain', 'saved')).toBe('')
  expect(provider.render.mock.calls.at(-1)?.[0]).toMatchObject({
    name: 'plain',
    path: undefined,
    template: undefined,
    menu: false,
    bindings: [],
  })
  provider.render.mockImplementationOnce((props) =>
    props.renderPageActions({
      preview: { label: 'Preview', open: false, toggle: vi.fn() },
    }),
  )
  expect(render('plain')).toContain('aria-label="Preview"')
})

it.each([undefined, 'saved'])(
  'identifies raw editors and withholds bindings even if a draft is provided (revision %s)',
  (revision) => {
    render('posts', revision, true)
    expect(provider.render.mock.calls.at(-1)?.[0]).toMatchObject({
      raw: true,
      bindings: [],
    })
  },
)
