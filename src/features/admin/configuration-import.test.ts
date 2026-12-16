import { readFileSync } from 'node:fs'
import { load } from 'js-yaml'
import { describe, expect, it } from 'vitest'
import { importConfiguration } from './configuration-import'

describe('Decap and Sveltia configuration import', () => {
  it('produces the documented configuration from the migration guide', () => {
    const guide = readFileSync(
      new URL('../../../docs/public/guides/import.md', import.meta.url),
      'utf8',
    )
    const [source, expected] = Array.from(
      guide.matchAll(/```yaml\n([\s\S]*?)```/g),
      (match) => match[1],
    )
    expect(load(importConfiguration(source))).toEqual(load(expected))
  })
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
          fields: [{ name: 'title', type: 'string', required: false }],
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
