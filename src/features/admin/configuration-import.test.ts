import { readFileSync } from 'node:fs'
import { load } from 'js-yaml'
import { describe, expect, it } from 'vitest'
import { convertCmsConfiguration } from '#/shared/configuration-import'
import { importConfiguration } from './configuration-import'

describe('Decap and Sveltia configuration import', () => {
  it.each(['decap', 'sveltia'])(
    'matches the documented %s configuration after the guide’s setup steps',
    (cms) => {
      const guide = readFileSync(
        new URL(`../../../docs/public/migration/${cms}.md`, import.meta.url),
        'utf8',
      )
      const [source, expected] = Array.from(
        guide.matchAll(/```yaml(?: title="\.pages\.yml")?\n([\s\S]*?)```/g),
        (match) => match[1],
      )
      const draft = importConfiguration(source)
      // Only the Sveltia guide adds a setting to preserve an unlisted subtitle.
      const settings =
        cms === 'sveltia' ? '\nsettings:\n  content:\n    merge: true\n' : ''
      expect(load(draft + settings)).toEqual(load(expected))
    },
  )
  it('imports file collections without copying backend details', () => {
    const result = importConfiguration(`
backend: { name: github, repo: company/project }
collections:
  - name: site
    files:
      - name: home
        file: data/home.yml
        fields:
          - {name: title, widget: string, required: false}
`)
    expect(load(result)).toEqual({
      content: [
        {
          type: 'file',
          name: 'site-home',
          label: 'home',
          path: 'data/home.yml',
          operations: { delete: false },
          fields: [{ name: 'title', type: 'string', required: false }],
        },
      ],
    })
  })
  it('protects fixed files and preserves nested media lists', () => {
    const config = importConfiguration(`
collections:
  - name: pages
    delete: false
    files:
      - name: home
        file: content/home.md
        format: toml-frontmatter
        fields:
          - name: hero
            widget: object
            fields:
              - {name: images, widget: image, multiple: true}
              - {name: files, widget: file, multiple: true}
              - {name: cover, widget: image, multiple: false}
              - {name: tags, widget: select, multiple: true, options: [a, b]}
`)
    expect(load(config)).toMatchObject({
      content: [
        {
          format: 'toml-frontmatter',
          operations: { delete: false },
          fields: [
            {
              fields: [
                { type: 'image', options: { multiple: true } },
                { type: 'file', options: { multiple: true } },
                { type: 'image' },
                {
                  type: 'select',
                  options: { multiple: true, values: ['a', 'b'] },
                },
              ],
            },
          ],
        },
      ],
    })
    expect(config.match(/multiple: true/g)).toHaveLength(3)
  })

  it.each([
    ['frontmatter', 'yaml-frontmatter', 'md'],
    ['yaml-frontmatter', 'yaml-frontmatter', 'md'],
    ['toml-frontmatter', 'toml-frontmatter', 'md'],
    ['json-frontmatter', 'json-frontmatter', 'md'],
    ['toml', 'toml', 'toml'],
    ['json', 'json', 'json'],
    ['yml', 'yaml', 'yml'],
    ['yaml', 'yaml', 'yml'],
  ])('imports %s with its default extension', (format, expected, ext) => {
    const draft = importConfiguration(`
collections:
  - name: posts
    folder: posts
    delete: false
    format: ${format}
    fields: [{name: title}]
`)
    expect(load(draft)).toMatchObject({
      content: [
        {
          filename: '{primary}.' + ext,
          format: expected,
          operations: { delete: false },
        },
      ],
    })
  })

  it('separates global slug settings from a collection template and warns about naming', () => {
    const draft = importConfiguration(`
slug: {encoding: ascii, clean_accents: true, sanitize_replacement: "_"}
collections:
  - name: posts
    folder: posts
    create: true
    format: yaml-frontmatter
    extension: mdx
    slug: "{{year}}-{{month}}-{{day}}-{{slug}}"
    fields: [{name: title}]
`)
    expect(draft).toMatch(/^# .*slug/i)
    expect(load(draft)).toMatchObject({
      content: [
        {
          filename: '{year}-{month}-{day}-{primary}.mdx',
          operations: { create: true, delete: true },
        },
      ],
    })
  })

  it('preserves a dated slug and the identifier field for new posts', () => {
    const value = importConfiguration(`
collections:
  - name: posts
    folder: _posts
    slug: "{{year}}-{{month}}-{{day}}-{{slug}}"
    identifier_field: headline
    fields:
      - {name: headline, widget: string}
      - {name: date, widget: datetime}
`)
    expect(load(value)).toMatchObject({
      content: [
        {
          filename: '{year}-{month}-{day}-{primary}.md',
          view: { primary: 'headline' },
          fields: [
            { name: 'headline' },
            { name: 'date', type: 'date', options: { time: true } },
          ],
        },
      ],
    })
  })
  it.each([
    'slug: custom\ncollections: [{name: posts, folder: news, fields: [{name: title}]}]',
    'slug: {unknown: true}\ncollections: [{name: posts, folder: news, fields: [{name: title}]}]',
    'collections: [{name: posts, folder: news, delete: "false", fields: [{name: title}]}]',
    'collections: [{name: posts, folder: news, format: xml, fields: [{name: title}]}]',
    'collections: [{name: posts, folder: news, fields: [{name: cover, widget: image, multiple: "false"}]}]',
    'collections: [{name: posts,folder: news,slug: custom,fields: [{name: title}]}]',
    'collections: [',
    'collections: []',
    'collections: [{name: invalid}]',
    'collections: &cyclic [*cyclic]',
    'collections: [{name: posts,folder: news,fields: [{name: title, widget: custom}]}]',
    'collections: [{name: posts,folder: news,fields: [{name: title, widget: constructor}]}]',
  ])('rejects invalid or unsupported input %s', (source) => {
    expect(() => importConfiguration(source)).toThrow()
  })
})

describe('lossless configuration import', () => {
  const collection = {
    name: 'posts',
    folder: 'posts',
    fields: [{ name: 'title' }],
  }
  it.each([
    ['/', '/'],
    ['///', '/'],
    ['/images//', '/images'],
    ['', ''],
  ])('normalizes the media path %j', (path, output) => {
    const draft = importConfiguration(
      JSON.stringify({
        media_folder: 'public/images/',
        public_folder: path,
        collections: [collection],
      }),
    )
    expect(load(draft)).toMatchObject({
      media: { input: 'public/images', output },
    })
  })
  it('rejects recursive field groups before building a draft', () => {
    const fields: unknown[] = []
    fields.push({ name: 'loop', widget: 'object', fields })
    expect(() =>
      convertCmsConfiguration({ collections: [{ ...collection, fields }] }),
    ).toThrow(/circular/)
    const nested = Array.from({ length: 33 }).reduce<unknown[]>(
      (children) => [{ name: 'nested', widget: 'object', fields: children }],
      [],
    )
    expect(() =>
      convertCmsConfiguration({
        collections: [{ ...collection, fields: nested }],
      }),
    ).toThrow(/32 levels/)
  })
  it.each([true, false])(
    'maps protected singletons alongside collections (%s)',
    (mixed) => {
      const source = importConfiguration(
        JSON.stringify({
          ...(mixed && { collections: [collection] }),
          singletons: [
            {
              name: 'home',
              file: 'data/home.yml',
              fields: [{ name: 'title' }],
            },
          ],
        }),
      )
      const result = load(source) as { content: unknown[] }
      expect(result.content).toHaveLength(mixed ? 2 : 1)
      expect(result.content.at(-1)).toMatchObject({
        name: 'home',
        type: 'file',
        path: 'data/home.yml',
        operations: { delete: false },
      })
    },
  )
  it.each([
    { media_libraries: { cloudinary: { config: { cloud_name: 'test' } } } },
    { singletons: {} },
    {
      singletons: [
        { name: 'posts', file: 'data/a.yml', fields: [{ name: 'name' }] },
      ],
    },
    {
      collections: [
        { ...collection, create: true, identifier_field: 'headline' },
      ],
    },
    {
      collections: [
        {
          ...collection,
          identifier_field: 'title',
          fields: [{ name: 'title', widget: 'boolean' }],
        },
      ],
    },
    {
      collections: [
        { ...collection, fields: [{ name: 'title', required: 'false' }] },
      ],
    },
    {
      collections: [
        {
          ...collection,
          fields: [{ name: 'title' }, { name: 'title', widget: 'text' }],
        },
      ],
    },
    {
      collections: [
        {
          ...collection,
          fields: [
            {
              name: 'meta',
              widget: 'object',
              fields: [{ name: 'a' }, { name: 'a' }],
            },
          ],
        },
      ],
    },
    {
      collections: [
        { ...collection, fields: [{ name: 'title', multiple: true }] },
      ],
    },
    {
      collections: [
        { ...collection, fields: [{ name: 'title', widget: 'select' }] },
      ],
    },
    {
      collections: [
        { ...collection, fields: [{ name: 'title', options: ['a'] }] },
      ],
    },
    {
      collections: [{ ...collection, fields: [{ name: 'title', fields: [] }] }],
    },
    {
      collections: [
        {
          name: 'pages',
          slug: '{{slug}}',
          files: [
            { name: 'home', file: 'index.yml', fields: [{ name: 'title' }] },
          ],
        },
      ],
    },
  ])('rejects unsupported or ambiguous input %j', (options) => {
    expect(() =>
      importConfiguration(
        JSON.stringify({ collections: [collection], ...options }),
      ),
    ).toThrow()
  })
  it('keeps relative media output, independent nested names and review notes', () => {
    const source = importConfiguration(
      JSON.stringify({
        media_folder: 'assets',
        public_folder: '',
        publish_mode: 'editorial_workflow',
        collections: [
          {
            ...collection,
            identifier_field: 'meta.title',
            slug: '{{year}}-{{month}}-{{day}}-{{slug}}',
            fields: [
              { name: 'title' },
              { name: 'meta', widget: 'object', fields: [{ name: 'title' }] },
              { name: 'body', widget: 'markdown' },
            ],
          },
        ],
      }),
    )
    expect(load(source)).toMatchObject({
      media: { output: '' },
      content: [{ view: { primary: 'meta.title' } }],
    })
    expect(source).toContain('# Editorial workflow')
    expect(source).toContain('# Dated filenames')
    expect(source).toContain('# Markdown')
  })
  it('applies the size limit to UTF-8 bytes', () => {
    expect(() =>
      importConfiguration(
        '#' +
          '語'.repeat(90000) +
          '\n' +
          JSON.stringify({ collections: [collection] }),
      ),
    ).toThrow('too large')
  })
})
