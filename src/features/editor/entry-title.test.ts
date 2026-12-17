import { describe, expect, it } from 'vitest'

import { getEntryTitle } from './entry-title'

describe('getEntryTitle', () => {
  it('uses the configured primary field for an existing structured entry', () => {
    expect(
      getEntryTitle({
        content: { metadata: { title: 'Hello world' } },
        filename: 'hello.md',
        primaryField: 'metadata.title',
      }),
    ).toBe('Hello world')
  })

  it('falls back to the filename when the primary value is empty', () => {
    expect(
      getEntryTitle({
        content: { title: '' },
        filename: 'hello.md',
        primaryField: 'title',
      }),
    ).toBe('hello.md')
  })

  it.each([
    [{ title: 'Page content title' }, 'title'],
    [[{ title: 'Publication one' }, { title: 'Publication two' }], 'title'],
    ['raw file source', undefined],
  ])(
    'uses the fixed-file label regardless of content shape',
    (content, primaryField) => {
      expect(
        getEntryTitle({
          content,
          filename: 'publications.json',
          primaryField,
          schemaType: 'file',
          label: 'Intro',
        }),
      ).toBe('Intro')
    },
  )

  it('uses the filename if a fixed-file label is unavailable', () => {
    expect(
      getEntryTitle({
        schemaType: 'file',
        filename: 'publications.json',
        label: '  ',
      }),
    ).toBe('publications.json')
  })

  it('keeps collection titles tied to the entry rather than the collection label', () => {
    expect(
      getEntryTitle({
        content: { title: 'New title' },
        primaryField: 'title',
        schemaType: 'collection',
        label: 'Posts',
        filename: 'post.json',
      }),
    ).toBe('New title')
  })
})

describe('localized entry titles', () => {
  const i18n = {
    scheme: 'fields',
    default: 'en',
    locales: [
      { code: 'en', label: 'English' },
      { code: 'fr', label: 'French' },
    ],
  }
  const base = { filename: 'post.json', primaryField: 'title' }
  it('selects the default or requested language from field maps', () => {
    const input = {
      ...base,
      schema: { i18n, fields: [{ name: 'title', localized: true }] },
      content: { title: { en: 'Hello', fr: 'Bonjour' } },
    }
    expect(getEntryTitle(input)).toBe('Hello')
    expect(getEntryTitle({ ...input, locale: 'fr' })).toBe('Bonjour')
  })
  it('projects whole-entry localization before finding nested titles', () => {
    expect(
      getEntryTitle({
        ...base,
        primaryField: 'metadata.title',
        schema: { i18n, localized: true },
        content: { en: { metadata: { title: 'Hello' } } },
      }),
    ).toBe('Hello')
  })
  it.each([{ en: 'Hello' }, ['Hello'], null, ''])(
    'never coerces a non-title into display text',
    (title) => {
      expect(getEntryTitle({ ...base, content: { title } })).toBe('post.json')
    },
  )
  it('uses the filename for a missing translation', () => {
    expect(
      getEntryTitle({
        ...base,
        schema: { i18n, fields: [{ name: 'title', localized: true }] },
        locale: 'fr',
        content: { title: { en: 'Hello' } },
      }),
    ).toBe('post.json')
  })
})
