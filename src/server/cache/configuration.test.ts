import { describe, expect, it } from 'vitest'

import { createConfigurationSchema } from '#/shared/configuration-schema'
import { parseConfigurationFile } from '#/server/cache/configuration'

function encode(value: string) {
  return btoa(value)
}

describe('parseConfigurationFile', () => {
  it('decodes, normalizes, and validates repository configuration', () => {
    const configuration = parseConfigurationFile(
      encode(`
media: public/images
content:
  - name: posts
    type: collection
    path: content/posts
    fields:
      - name: title
        type: string
`),
    )

    expect(configuration).toMatchObject({
      media: [
        {
          name: 'default',
          input: 'public/images',
          output: '/public/images',
        },
      ],
      content: [
        {
          name: 'posts',
          filename: '{year}-{month}-{day}-{primary}.md',
          format: 'yaml-frontmatter',
        },
      ],
    })
  })

  it('rejects invalid YAML before caching it', () => {
    expect(() => parseConfigurationFile(encode('content: [invalid'))).toThrow()
  })

  it('loads legacy settings, paths, commit templates, and reusable fields', () => {
    const configuration = parseConfigurationFile(
      encode(`
cache: true
hide: true
settings:
  cache:
  config:
  commit:
    templates:
    message: { update: Update project }
customFields:
  question: &question { name: question, type: string }
components:
  faqItem:
    fields: [*question]
media:
  input: /uploads/
  output: /assets/
  commit:
    message: { update: Update media }
content:
  - name: pages
    type: group
    items:
      - name: posts
        type: collection
        path: /posts/
        commit:
          message: { update: Update posts }
        fields:
          - { name: faq, component: faqItem, type: string }
          - { name: title, component: missing, type: string }
          - name: nested
            fields: [*question]
`),
    )

    expect(configuration).toMatchObject({
      settings: {
        cache: true,
        config: false,
        commit: { templates: { update: 'Update project' } },
      },
      media: [
        {
          input: 'uploads',
          output: '/assets',
          commit: { templates: { update: 'Update media' } },
        },
      ],
      content: [
        {
          name: 'posts',
          path: 'posts',
          commit: { templates: { update: 'Update posts' } },
          fields: [
            { name: 'faq', type: 'object', fields: [{ name: 'question' }] },
            { name: 'title', type: 'string' },
            { name: 'nested', type: 'object', fields: [{ name: 'question' }] },
          ],
        },
      ],
    })
  })

  it('trims a legacy string media path and rejects paths outside the repo', () => {
    expect(parseConfigurationFile(encode('media: /uploads/'))).toMatchObject({
      media: [{ input: 'uploads', output: '/uploads' }],
    })
    expect(() => parseConfigurationFile(encode('media: /../uploads/'))).toThrow(
      'cannot escape the repository root',
    )
  })

  it('uses root toggles when legacy settings is empty', () => {
    expect(
      parseConfigurationFile(encode('cache: true\nhide: true\nsettings:\n')),
    ).toMatchObject({ settings: { cache: true, config: false } })
  })

  it('validates a block key using the inherited component type and blocks', () => {
    const source = `
components:
  layout:
    type: block
    blocks:
      - name: hero
        fields: [{ name: title, type: string }]
  inherited:
    component: layout
content:
  - name: pages
    type: collection
    path: pages
    fields:
      - name: sections
        type: string
        component: inherited
        blockKey: kind
`
    const expected = {
      content: [
        {
          fields: [
            { type: 'block', blockKey: 'kind', blocks: [{ name: 'hero' }] },
          ],
        },
      ],
    }

    expect(parseConfigurationFile(encode(source))).toMatchObject(expected)
    expect(
      parseConfigurationFile(
        encode(source.replace('        type: string\n', '')),
      ),
    ).toMatchObject(expected)
    expect(() =>
      parseConfigurationFile(
        encode(source.replace('    type: block', '    type: string')),
      ),
    ).toThrow("'blockKey' attribute is only valid")
  })

  it('decodes UTF-8 configuration with whitespace in the base64', () => {
    const source =
      'content:\n  - name: posts\n    label: Café 🐈\n    type: collection\n    path: posts\n'
    const encoded = Buffer.from(source)
      .toString('base64')
      .replace(/(.{20})/g, '$1\n')
    expect(parseConfigurationFile(encoded)).toMatchObject({
      content: [{ name: 'posts', label: 'Café 🐈' }],
    })
  })
})

it('validates plugin properties when loading a repository configuration', () => {
  const schema = createConfigurationSchema([
    {
      id: 'cloud',
      configurationSchema: {
        media: {
          storage: {
            action: 'add',
            schema: (z) => z.string().min(1).optional(),
          },
        },
      },
    },
  ])
  expect(
    parseConfigurationFile(
      encode('media:\n  input: images\n  output: /images\n  storage: assets'),
      schema,
    ),
  ).toMatchObject({ media: [{ storage: 'assets' }] })
  expect(() =>
    parseConfigurationFile(
      encode('media:\n  input: images\n  output: /images\n  storage: 42'),
      schema,
    ),
  ).toThrow()
})
