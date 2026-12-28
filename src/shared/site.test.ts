import { expect, it, vi } from 'vitest'
import { ConfigurationSchema } from './configuration-schema'
import { siteBase, sitePath, siteTarget, SiteSettings } from './site'

it('resolves exact branches first, preserves base directories and encodes saved fields', () => {
  const config = {
    branches: {
      main: { url: 'https://example.org/docs/', environment: 'production' },
      '*': { url: 'https://{branch-slug}.example.org', environment: 'preview' },
    },
  }
  expect(siteTarget(config, 'main')).toEqual({
    url: 'https://example.org/docs',
    environment: 'production',
  })
  expect(siteTarget(config, 'feat/Foo_bar')).toEqual({
    url: 'https://feat-foo-bar.example.org',
    environment: 'preview',
  })
  expect(
    siteTarget({ branches: { main: config.branches.main } }, 'missing'),
  ).toBeUndefined()
  expect(
    siteTarget({ url: 'https://example.org' }, 'main')?.environment,
  ).toBeUndefined()
  for (const settings of [
    { branches: {} },
    { ...config, url: 'https://example.org' },
    { branches: { main: { environment: 'production' } } },
  ])
    expect(SiteSettings.safeParse(settings).success).toBe(false)
  expect(
    sitePath(
      '/{locale}/{basename}/{fields.slug}/',
      'posts/hello.md',
      { slug: 'cool #1' },
      'fr',
    ),
  ).toBe('/fr/hello/cool%20%231/')
  for (const slug of ['..', 'x/y', null, {}, ''])
    expect(sitePath('/{fields.slug}', 'a.md', { slug })).toBeUndefined()
})
it('rejects unsafe destinations and missing tokens', () => {
  for (const url of [
    'http://other.org',
    'javascript:alert(1)',
    'https://me@host',
    'https://host?q=1',
  ])
    expect(siteBase(url, 'main')).toBeUndefined()
  for (const path of [
    '//a',
    '/../a',
    '/a/../b',
    '/a/%2e%2e',
    '/{slug}',
    '/{fields.slug}',
  ])
    expect(sitePath(path, 'a.md', {})).toBeUndefined()
})
it('supports both file and collection settings in Core', () => {
  const config = {
    settings: {
      site: {
        branches: {
          main: { url: 'https://site.org' },
          '*': { url: 'https://{branch-slug}.site.org' },
        },
      },
    },
    content: ['file', 'collection'].map((type) => ({
      name: type,
      type,
      path: type === 'file' ? 'about.md' : 'posts',
      site: { path: '/about/', menu: true, template: '/example/' },
      fields: [
        { name: 'title', type: 'string', preview: 'h1' },
        {
          name: 'body',
          type: 'rich-text',
          preview: { target: '.body', bind: 'html' },
        },
      ],
    })),
  }
  expect(ConfigurationSchema.safeParse(config).success).toBe(true)
  config.content[0].fields[1].preview = { target: 'article', bind: 'onclick' }
  expect(ConfigurationSchema.safeParse(config).success).toBe(false)
})

it('resolves configured sites on browsers without the static URL parser', () => {
  const original = URL
  class LegacyURL extends original {}
  Object.defineProperty(LegacyURL, 'parse', { value: undefined })
  vi.stubGlobal('URL', LegacyURL)
  try {
    expect(
      SiteSettings.safeParse({ url: 'https://example.com/docs' }).success,
    ).toBe(true)
    expect(siteBase('invalid', 'main')).toBeUndefined()
  } finally {
    vi.unstubAllGlobals()
  }
})
