import { existsSync } from 'node:fs'
import { expect, it } from 'vitest'
import {
  REPOSITORY_TEMPLATES,
  selectTemplate,
  templateSearch,
} from './repository-templates'
import { parseTemplateCopy } from './requests/repository-template'

it('maps each starter to its packaged logo and approved GitHub source', () => {
  expect(new Set(REPOSITORY_TEMPLATES.map((entry) => entry.id)).size).toBe(12)
  for (const { id, logo, repository } of REPOSITORY_TEMPLATES) {
    expect(existsSync(`public${logo}`)).toBe(true)
    expect(templateSearch({ template: id })).toEqual({ template: id })
    expect(templateSearch({ state: `template-${id}` })).toEqual({
      template: id,
    })
    expect(
      parseTemplateCopy({
        template: repository,
        name: id,
        account: {
          login: 'owner',
          installationId: 1,
          type: 'user',
          repositorySelection: 'all',
        },
      }),
    ).toMatchObject({
      templateOwner: 'pagescms',
      templateRepo: `${id}-template`,
    })
  }
})

it('only accepts known templates from direct links or installation returns', () => {
  expect(templateSearch({ template: 'astro' }).template).toBe('astro-blog')
  expect(
    templateSearch({ template: 'zola-blog', state: 'template-astro-blog' })
      .template,
  ).toBe('zola-blog')
  for (const template of [
    'owner/repo',
    'unknown',
    'https://example.com',
    ['astro-blog'],
    {},
    123,
  ]) {
    expect(templateSearch({ template }).template).toBeUndefined()
  }
  expect(templateSearch({ state: 'astro-blog' }).template).toBeUndefined()
  expect(
    templateSearch({ state: 'template-owner/repo' }).template,
  ).toBeUndefined()
})

it('clears a consumed installation selection while preserving other search parameters', () => {
  expect(
    selectTemplate({ state: 'template-hugo-blog', extra: 'value' }),
  ).toEqual({ extra: 'value' })
  expect(selectTemplate({ state: 'other' }, 'astro-blog')).toEqual({
    template: 'astro-blog',
    state: 'other',
  })
})
