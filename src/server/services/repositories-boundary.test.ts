import { describe, expect, it } from 'vitest'

import { parseRepositorySearch } from '#/shared/repository-search'
import { parseTemplateCopy } from '#/shared/requests/repository-template'

describe('parseRepositorySearch', () => {
  it('normalizes a bounded repository search', () => {
    expect(
      parseRepositorySearch({
        account: {
          login: 'PagesCMS',
          type: 'org',
          repositorySelection: 'all',
          installationId: 42,
        },
        keyword: '  documentation  ',
      }),
    ).toEqual({
      account: {
        login: 'PagesCMS',
        type: 'org',
        repositorySelection: 'all',
        installationId: 42,
      },
      keyword: 'documentation',
    })
  })

  it.each([
    { account: null },
    {
      account: {
        login: '../owner',
        type: 'org',
        repositorySelection: 'all',
        installationId: 42,
      },
    },
    {
      account: {
        login: 'owner',
        type: 'org',
        repositorySelection: 'all',
        installationId: -1,
      },
    },
  ])('rejects invalid account input', (input) => {
    expect(() => parseRepositorySearch(input)).toThrow()
  })
})

describe('parseTemplateCopy', () => {
  const account = {
    login: 'PagesCMS',
    type: 'org' as const,
    repositorySelection: 'all' as const,
    installationId: 42,
  }

  it.each([true, false])('honors explicit private=%s', (visibility) => {
    expect(
      parseTemplateCopy({
        account,
        name: 'blog.test_1',
        private: visibility,
        template: 'pagescms/zola-blog-template',
      }).private,
    ).toBe(visibility)
  })

  it('defaults to private when the request omits visibility', () => {
    expect(
      parseTemplateCopy({
        account,
        name: 'my-blog',
        template: 'pagescms/astro-blog-template',
      }),
    ).toEqual({
      account,
      name: 'my-blog',
      private: true,
      templateOwner: 'pagescms',
      templateRepo: 'astro-blog-template',
    })
  })

  it.each([
    ...[
      '',
      'My blog',
      'bad..name',
      'trailing.',
      'test.GIT',
      'a'.repeat(101),
    ].map((name) => ({ name, template: 'pagescms/astro-blog-template' })),
    {
      name: 'my-blog',
      private: 'false',
      template: 'pagescms/astro-blog-template',
    },
    { name: '.hidden', template: 'pagescms/astro-blog-template' },
    { name: 'bad/name', template: 'pagescms/astro-blog-template' },
    { name: 'blog', template: 'unknown/template' },
  ])('rejects invalid template requests', (input) => {
    expect(() => parseTemplateCopy({ account, ...input })).toThrow()
  })
})
