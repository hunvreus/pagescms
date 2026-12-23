import { beforeEach, describe, expect, it, vi } from 'vitest'
import {
  registerRepositoryReader,
  invalidateRepositoryReads,
} from '#/server/cache/repository-read'
import { loadReferenceOptions } from './reference'
import { selectedReferenceOptions } from '#/lib/reference-pages'
import type { RequestServices } from '#/server/context'
import type { Database } from '#/server/db/client'
import type { RepositoryAccessService } from '#/server/access/repository'

const mocks = vi.hoisted(
  (): { schema: Record<string, unknown>; get: ReturnType<typeof vi.fn> } => ({
    schema: {},
    get: vi.fn(),
  }),
)
const customRead = vi.hoisted(() =>
  vi.fn(
    (
      value: unknown,
      _field: unknown,
      configuration: { content: Array<{ name: string }> },
    ) => {
      const name = configuration.content[0].name
      expect(Object.isFrozen(configuration)).toBe(true)
      expect(Object.isFrozen(configuration.content[0])).toBe(true)
      expect(() => {
        configuration.content[0].name = 'mutated'
      }).toThrow(TypeError)
      return `${name}:${String(value)}`
    },
  ),
)
vi.mock('#/fields/registry', () => ({
  customFieldDefinition: (type: string) =>
    type === 'test-reference-custom' ? { read: customRead } : undefined,
}))
vi.mock('#/server/cache/configuration', () => ({
  createConfigurationStore: () => ({
    get: async () => ({ object: { content: [mocks.schema] } }),
  }),
}))
vi.mock('#/server/cache/directory', () => ({
  createDirectoryCache: () => ({ get: mocks.get }),
}))
const base = {
  database: {} as Database,
  repositoryAccess: {
    resolve: async () => ({ api: {} }),
  } as unknown as RepositoryAccessService,
  user: { id: 'u', email: 'u@example.com', githubUsername: null },
  owner: 'o',
  repo: 'r',
  branch: 'main',
  collection: 'posts',
  query: '',
  valueTemplate: '{path}',
  labelTemplate: '{name}',
  searchFields: ['name'],
  selectedValues: [] as string[],
}
const file = (
  name: string,
  fields: Record<string, unknown>,
  path = `posts/${name}`,
) => ({ type: 'file', name, path, content: JSON.stringify(fields) })
beforeEach(() => {
  vi.clearAllMocks()
  mocks.schema = {
    type: 'collection',
    name: 'posts',
    path: 'posts',
    format: 'json',
    fields: [{ name: 'title', type: 'string' }],
  }
})

describe('reference resolution', () => {
  it('uses the filename stem independently of the primary and slug fields', async () => {
    mocks.get.mockResolvedValue({
      entries: [
        file('audit.json', {
          title: 'Performance Audit',
          slug: 'performance-audit',
        }),
        file('other.v2.json', {}),
      ],
    })
    const request = {
      ...base,
      valueTemplate: '{basename}',
      labelTemplate: '{basename} {primary} {slug} {fields.slug} {name}',
    }
    const result = await loadReferenceOptions(request)
    expect(result.options[0]).toEqual({
      value: 'audit',
      label:
        'audit Performance Audit performance-audit performance-audit audit.json',
    })
    expect(result.options[1].value).toBe('other.v2')
    expect(
      (await loadReferenceOptions({ ...request, selectedValues: ['audit'] }))
        .options,
    ).toEqual([result.options[0]])
  })
  it('resolves localized bundle nodes to the final folder and searches by basename', async () => {
    mocks.schema.view = { node: { filename: '_index.json' } }
    mocks.schema.subfolders = false
    mocks.schema.i18n = {
      scheme: 'files',
      default: 'en',
      locales: [{ code: 'en' }, { code: 'fr' }],
      path: {
        type: 'filename',
        position: 'suffix',
        separator: '.',
        default: 'omit',
      },
    }
    mocks.get.mockResolvedValue({
      entries: [
        file('_index.fr.json', {}, 'posts/jane.doe/_index.fr.json'),
        file('audit.fr.json', {}),
        file('_index.fr.json', {}),
      ],
    })
    const input = {
      ...base,
      locale: 'fr',
      valueTemplate: '{basename}',
      searchFields: ['basename'],
    }
    expect(
      (await loadReferenceOptions(input)).options.map((x) => x.value),
    ).toEqual(['jane.doe', 'audit', '_index'])
    expect(
      (await loadReferenceOptions({ ...input, query: 'JANE' })).options,
    ).toEqual([{ value: 'jane.doe', label: '_index.fr.json' }])
  })
  it('retains existing basename fields and never fills in a missing declared field', async () => {
    mocks.get.mockResolvedValue({
      entries: [file('a.json', { basename: 'custom' }), file('b.json', {})],
    })
    const request = {
      ...base,
      valueTemplate: '{basename}',
      labelTemplate: '{fields.basename}',
    }
    expect((await loadReferenceOptions(request)).options).toEqual([
      { value: 'custom', label: 'custom' },
      { value: 'b', label: '' },
    ])
    mocks.schema.fields = [{ name: 'basename', type: 'string' }]
    expect((await loadReferenceOptions(request)).options).toEqual([
      { value: 'custom', label: 'custom' },
    ])
  })

  it('shares frozen configuration with custom field reads', async () => {
    mocks.schema.fields = [{ name: 'title', type: 'test-reference-custom' }]
    mocks.get.mockResolvedValue({
      entries: [
        file('one.json', { title: 'One' }),
        file('two.json', { title: 'Two' }),
      ],
    })
    const result = await loadReferenceOptions({
      ...base,
      labelTemplate: '{title}',
    })
    expect(result.options.map((option) => option.label)).toEqual([
      'posts:One',
      'posts:Two',
    ])
    expect(customRead).toHaveBeenCalledTimes(2)
    expect(customRead.mock.calls[0][2]).toBe(customRead.mock.calls[1][2])
  })
  it('discovers nested primary fields, indexed paths and escaped braces', async () => {
    mocks.schema.fields = [
      {
        name: 'seo',
        type: 'object',
        fields: [{ name: 'title', type: 'string' }],
      },
    ]
    mocks.get.mockResolvedValue({
      entries: [
        file('one.json', {
          seo: { title: 'Hello' },
          authors: [{ name: 'Ronan' }],
        }),
      ],
    })
    expect(
      (
        await loadReferenceOptions({
          ...base,
          labelTemplate: '{primary} {authors[0].name} \\{literal\\}',
        })
      ).options,
    ).toEqual([{ value: 'posts/one.json', label: 'Hello Ronan {literal}' }])
  })
  it('applies read transforms and filename dates without inventing default values', async () => {
    mocks.schema.filename = '{year}-{month}-{day}-{primary}.json'
    mocks.schema.fields = [
      { name: 'date', type: 'date', options: { format: 'dd/MM/yyyy' } },
      { name: 'id', type: 'uuid' },
    ]
    mocks.get.mockResolvedValue({
      entries: [
        file('2026-10-19-one.json', { date: '19/10/2026' }),
        file('2026-10-19-two.json', {}),
      ],
    })
    expect(
      (
        await loadReferenceOptions({ ...base, labelTemplate: '{date} {id}' })
      ).options.map((option) => option.label),
    ).toEqual(['2026-10-19 ', '2026-10-19 '])
  })
  it('continues through more than 100 files in one directory', async () => {
    mocks.get.mockResolvedValue({
      entries: Array.from({ length: 205 }, (_, i) =>
        file(`${i}.json`, { title: `Title ${i}` }),
      ),
    })
    const page = await loadReferenceOptions(base)
    expect(page.options).toHaveLength(100)
    expect(page.cursor).toBeDefined()
    const second = await loadReferenceOptions({ ...base, cursor: page.cursor })
    const third = await loadReferenceOptions({ ...base, cursor: second.cursor })
    expect(
      [...page.options, ...second.options, ...third.options].map(
        (option) => option.value,
      ),
    ).toEqual(Array.from({ length: 205 }, (_, i) => `posts/${i}.json`))
    expect(third.cursor).toBeUndefined()
  })
  it('continues scans beyond 50 directories for search and custom selected values', async () => {
    mocks.get.mockImplementation(async ({ path }: { path: string }) => ({
      entries:
        path === 'posts'
          ? Array.from({ length: 60 }, (_, i) => ({
              type: 'dir',
              name: String(i),
              path: `posts/${i}`,
            }))
          : [file('one.json', { title: path }, `${path}/one.json`)],
    }))
    const input = {
      ...base,
      valueTemplate: '{primary}',
      selectedValues: ['posts/59'],
    }
    const first = await loadReferenceOptions(input)
    expect(first.options).toEqual([])
    expect(first.cursor).toBeDefined()
    expect(
      await selectedReferenceOptions(
        (cursor) => loadReferenceOptions({ ...input, cursor }),
        input.selectedValues,
      ),
    ).toEqual([{ value: 'posts/59', label: 'one.json' }])
  })
  it('resolves default path selections in one cached directory call without scanning siblings', async () => {
    mocks.schema.fields = [{ name: 'title', type: 'test-reference-custom' }]
    mocks.get.mockResolvedValue({
      entries: [
        file('one.json', { title: 'One' }, 'posts/59/one.json'),
        file('two.json', { title: 'Two' }, 'posts/59/two.json'),
      ],
    })
    expect(
      (
        await loadReferenceOptions({
          ...base,
          selectedValues: ['posts/59/one.json'],
        })
      ).options,
    ).toEqual([{ value: 'posts/59/one.json', label: 'one.json' }])
    expect(mocks.get).toHaveBeenCalledTimes(1)
    expect(mocks.get.mock.calls[0][0].path).toBe('posts/59')
    expect(customRead).toHaveBeenCalledOnce()
  })
  it('retains immediate node enrichment with subfolders disabled, without duplicate recursive nodes', async () => {
    mocks.schema = {
      ...mocks.schema,
      subfolders: false,
      view: { node: { filename: 'index.json' } },
    }
    mocks.get.mockResolvedValue({
      entries: [
        file('root.json', {}),
        { type: 'dir', path: 'posts/child', name: 'child' },
        file('index.json', {}, 'posts/child/index.json'),
      ],
    })
    expect(
      (await loadReferenceOptions(base)).options.map((option) => option.value),
    ).toEqual(['posts/root.json', 'posts/child/index.json'])
    expect(mocks.get.mock.calls[0][0].nodeFilename).toBe('index.json')
  })
  it.each([
    '{"directories":["outside"],"offset":0}',
    '{"directories":["posts/../outside"],"offset":0}',
    '{"directories":["posts"],"offset":-1}',
    'broken',
  ])('rejects a forged continuation: %s', async (cursor) => {
    await expect(loadReferenceOptions({ ...base, cursor })).rejects.toThrow()
    expect(mocks.get).not.toHaveBeenCalled()
  })
})

it('continues a non-empty search query beyond the per-request directory budget', async () => {
  mocks.get.mockImplementation(async ({ path }: { path: string }) => ({
    entries:
      path === 'posts'
        ? Array.from({ length: 60 }, (_, i) => ({
            type: 'dir',
            name: String(i),
            path: `posts/${i}`,
          }))
        : [
            file(
              'one.json',
              { title: path === 'posts/59' ? 'Needle' : 'Other' },
              `${path}/one.json`,
            ),
          ],
  }))
  const input = { ...base, query: 'needle', searchFields: ['primary'] }
  const first = await loadReferenceOptions(input)
  expect(first.options).toEqual([])
  expect(first.cursor).toBeDefined()
  const next = await loadReferenceOptions({ ...input, cursor: first.cursor })
  expect(next.options).toEqual([
    { value: 'posts/59/one.json', label: 'one.json' },
  ])
  expect(next.cursor).toBeUndefined()
})
it('finishes a continuation whose directory shrank below its previous offset', async () => {
  mocks.get.mockResolvedValue({ entries: [file('one.json', {})] })
  expect(
    await loadReferenceOptions({
      ...base,
      cursor: JSON.stringify({ directories: ['posts'], offset: 100 }),
    }),
  ).toEqual({ options: [] })
  expect(mocks.get).toHaveBeenCalledTimes(1)
})

it('resolves same-file translated labels and the locale template token', async () => {
  mocks.schema.i18n = {
    scheme: 'fields',
    default: 'en',
    locales: [
      { code: 'en', label: 'English' },
      { code: 'fr', label: 'French' },
    ],
  }
  mocks.schema.fields = [{ name: 'title', type: 'string', localized: true }]
  mocks.get.mockResolvedValue({
    entries: [file('one.json', { title: { en: 'Hello', fr: 'Bonjour' } })],
  })
  expect(
    (
      await loadReferenceOptions({
        ...base,
        locale: 'fr',
        labelTemplate: '{primary} ({locale})',
      })
    ).options,
  ).toEqual([{ value: 'posts/one.json', label: 'Bonjour (fr)' }])
  expect(
    (
      await loadReferenceOptions({
        ...base,
        locale: 'ar',
        labelTemplate: '{primary}',
      })
    ).options,
  ).toEqual([{ value: 'posts/one.json', label: 'Hello' }])
})
it('discovers file translations above the literal collection root for references', async () => {
  mocks.schema.i18n = {
    scheme: 'files',
    default: 'en',
    locales: [
      { code: 'en', label: 'English' },
      { code: 'fr', label: 'French' },
    ],
    path: { type: 'folder', position: 'root', default: 'omit' },
  }
  mocks.get.mockImplementation(async ({ path }: { path: string }) => ({
    entries:
      path === 'fr/posts'
        ? [file('one.json', { title: 'Bonjour' }, 'fr/posts/one.json')]
        : [],
  }))
  expect(
    (
      await loadReferenceOptions({
        ...base,
        locale: 'fr',
        labelTemplate: '{primary}',
      })
    ).options,
  ).toEqual([{ value: 'fr/posts/one.json', label: 'Bonjour' }])
  expect(mocks.get.mock.calls[0][0].path).toBe('fr/posts')
})

it('excludes canonical filenames from non-default language references', async () => {
  mocks.schema.exclude = ['index.json']
  mocks.schema.i18n = {
    scheme: 'files',
    default: 'en',
    locales: [
      { code: 'en', label: 'English' },
      { code: 'fr', label: 'French' },
    ],
    path: {
      type: 'filename',
      position: 'suffix',
      separator: '.',
      default: 'omit',
    },
  }
  mocks.get.mockResolvedValue({
    entries: [
      file('index.fr.json', { title: 'Excluded' }),
      file('one.fr.json', { title: 'Bonjour' }),
    ],
  })
  const result = await loadReferenceOptions({
    ...base,
    locale: 'fr',
    labelTemplate: '{primary}',
  })
  expect(result.options).toEqual([
    { value: 'posts/one.fr.json', label: 'Bonjour' },
  ])
})

describe('references to a file containing a list', () => {
  const getFile = vi.fn()
  const authorizeFile = vi.fn(async (_path: string) => {})
  const input = {
    ...base,
    repositoryAccess: {
      resolve: async () => ({ api: { getFile } }),
    } as unknown as RepositoryAccessService,
    authorizeFile,
    valueTemplate: '{id}',
    labelTemplate: '{category}',
    searchFields: ['category'],
  }
  const rows = Array.from({ length: 105 }, (_, index) => ({
    id: index,
    category: 'Topic ' + index,
  }))
  function fileRows(value: unknown, sha = 'current') {
    getFile.mockResolvedValue({
      sha,
      content: Buffer.from(JSON.stringify(value)).toString('base64'),
    })
  }
  beforeEach(() => {
    mocks.schema = {
      type: 'file',
      name: 'posts',
      path: 'static/topics.json',
      format: 'json',
      list: true,
      fields: [
        { name: 'category', type: 'string' },
        { name: 'id', type: 'number' },
      ],
    }
    fileRows(rows)
  })
  it('keeps basename as a row field on list files', async () => {
    fileRows([{ basename: 'custom', category: 'Topic' }])
    expect(
      (await loadReferenceOptions({ ...input, valueTemplate: '{basename}' }))
        .options,
    ).toEqual([{ value: 'custom', label: 'Topic' }])
  })
  it('reads the configured file once, paginates and resolves selected values independently of search', async () => {
    const first = await loadReferenceOptions(input)
    expect(first.options).toHaveLength(100)
    expect(first.options[0]).toEqual({ label: 'Topic 0', value: '0' })
    expect(getFile).toHaveBeenCalledExactlyOnceWith(
      'o',
      'r',
      'static/topics.json',
      'main',
    )
    expect(mocks.get).not.toHaveBeenCalled()
    const next = await loadReferenceOptions({ ...input, cursor: first.cursor })
    expect(next.options).toHaveLength(5)
    expect(next.cursor).toBeUndefined()
    expect(
      (await loadReferenceOptions({ ...input, query: 'TOPIC 104' })).options,
    ).toEqual([{ label: 'Topic 104', value: '104' }])
    expect(
      (
        await loadReferenceOptions({
          ...input,
          selectedValues: ['103', 'missing'],
          query: 'unrelated',
        })
      ).options,
    ).toEqual([{ label: 'Topic 103', value: '103' }])
    fileRows(rows, 'changed')
    await expect(
      loadReferenceOptions({ ...input, cursor: first.cursor }),
    ).rejects.toThrow(/changed/)
  })
  it('never substitutes the primary label for a missing name key', async () => {
    mocks.schema.fields = [
      { name: 'title', type: 'string' },
      { name: 'name', type: 'string' },
    ]
    for (const name of [undefined, null, ' ']) {
      fileRows([
        { title: 'A', name: 'a' },
        { title: 'B', name },
      ])
      await expect(
        loadReferenceOptions({ ...input, valueTemplate: '{name}' }),
      ).rejects.toThrow(/row 2/)
    }
    fileRows([{ title: 'B' }])
    expect(
      (
        await loadReferenceOptions({
          ...input,
          valueTemplate: '{primary}',
          labelTemplate: '{name}',
        })
      ).options,
    ).toEqual([{ value: 'B', label: 'B' }])
  })
  it('rejects unsafe numeric keys, including nested and normalized values, but keeps string IDs exact', async () => {
    const id = '9007199254740993'
    getFile.mockResolvedValue({
      sha: 'big',
      content: btoa('[{"id":9007199254740993}]'),
    })
    await expect(loadReferenceOptions(input)).rejects.toThrow(/row 1.*string/i)
    fileRows([{ id }])
    await expect(loadReferenceOptions(input)).rejects.toThrow(/string/i)
    fileRows([{ id: 1.5 }])
    await expect(loadReferenceOptions(input)).rejects.toThrow(/safe integer/)
    fileRows([{ data: { id: Number(id) } }])
    await expect(
      loadReferenceOptions({
        ...input,
        valueTemplate: 'prefix-{fields.data.id}',
      }),
    ).rejects.toThrow(/string/i)
    mocks.schema.fields = [{ name: 'id', type: 'string' }]
    fileRows([{ id }])
    expect((await loadReferenceOptions(input)).options).toEqual([
      { value: id, label: id },
    ])
    fileRows([{ id: Number.MAX_SAFE_INTEGER }])
    expect((await loadReferenceOptions(input)).options[0].value).toBe(
      String(Number.MAX_SAFE_INTEGER),
    )
  })
  it('shares file reads across pages, searches and selections only after authorization and within a revision', async () => {
    const api = { getFile }
    registerRepositoryReader(api, 'reference-test')
    const cached = {
      ...input,
      repositoryAccess: {
        resolve: async () => ({ api }),
      } as unknown as RepositoryAccessService,
    }
    const page = await loadReferenceOptions(cached)
    await loadReferenceOptions({ ...cached, cursor: page.cursor })
    await loadReferenceOptions({ ...cached, query: 'Topic 104' })
    await loadReferenceOptions({ ...cached, selectedValues: ['2'] })
    authorizeFile.mockRejectedValueOnce(new Error('denied'))
    await expect(loadReferenceOptions(cached)).rejects.toThrow('denied')
    expect(authorizeFile).toHaveBeenCalledTimes(5)
    expect(getFile).toHaveBeenCalledTimes(1)
    await loadReferenceOptions({ ...cached, branch: 'other' })
    expect(getFile).toHaveBeenCalledTimes(2)
    invalidateRepositoryReads('o', 'r')
    fileRows([{ id: 'new' }], 'updated')
    await expect(
      loadReferenceOptions({ ...cached, cursor: page.cursor }),
    ).rejects.toThrow(/changed/)
    expect((await loadReferenceOptions(cached)).options[0].value).toBe('new')
    expect(getFile).toHaveBeenCalledTimes(3)
  })
  it('rejects missing keys and duplicates even outside the current page and query', async () => {
    fileRows([...rows, rows[1]])
    await expect(
      loadReferenceOptions({ ...input, query: 'other' }),
    ).rejects.toThrow(/rows 2 and 106/i)
    for (const id of ['   ', null, [], {}, undefined]) {
      fileRows([{ id }])
      await expect(loadReferenceOptions(input)).rejects.toThrow(/row 1/i)
    }
    await expect(
      loadReferenceOptions({ ...input, valueTemplate: '{path}' }),
    ).rejects.toThrow(/value/)
  })
  it('detects duplicate keys after formatting numbers and joining fields', async () => {
    fileRows([
      { id: 1, category: 'A' },
      { id: '1', category: 'B' },
    ])
    await expect(loadReferenceOptions(input)).rejects.toThrow(/rows 1 and 2/)
    fileRows([
      { id: 1, category: '2-3' },
      { id: 12, category: '-3' },
    ])
    await expect(
      loadReferenceOptions({ ...input, valueTemplate: '{id}{category}' }),
    ).rejects.toThrow(/rows 1 and 2/)
  })
  it('handles escaped tokens and falls back to the key for empty labels', async () => {
    fileRows([{ id: 7, category: 'Cats' }])
    expect(
      (await loadReferenceOptions({ ...input, valueTemplate: '\\{{id}\\}' }))
        .options,
    ).toEqual([{ value: '{7}', label: 'Cats' }])
    fileRows([{ id: 0 }, { id: 1, category: 'Alpha' }])
    expect(
      (
        await loadReferenceOptions({
          ...input,
          valueTemplate: '\\{{id}\\}:{path}',
          labelTemplate: '{name}',
        })
      ).options,
    ).toEqual([
      { value: '{0}:static/topics.json', label: '{0}:static/topics.json' },
      { value: '{1}:static/topics.json', label: 'Alpha' },
    ])
    fileRows([
      { id: 3, category: '' },
      { id: 2, category: 'Beta' },
      { id: 1, category: 'Alpha' },
    ])
    expect(
      (
        await loadReferenceOptions({
          ...input,
          selectedValues: ['1', '3'],
          query: 'zzz',
        })
      ).options,
    ).toEqual([
      { value: '3', label: '3' },
      { value: '1', label: 'Alpha' },
    ])
  })
  it('only resolves own fields when searching and formatting rows', async () => {
    fileRows([
      { id: 1, category: 'Safe' },
      { id: 2, category: 'Object model' },
    ])
    expect(
      (
        await loadReferenceOptions({
          ...input,
          valueTemplate: '{fields.id}',
          labelTemplate: '{__proto__}{fields.category}',
          searchFields: ['constructor', '__proto__', 'fields.category'],
          query: 'object',
        })
      ).options,
    ).toEqual([{ value: '2', label: 'Object model' }])
  })
  it('reports malformed files and enforces list limits', async () => {
    getFile.mockResolvedValue({ sha: 'broken', content: btoa('[{') })
    await expect(loadReferenceOptions(input)).rejects.toThrow(/valid JSON/)
    fileRows([])
    await expect(
      loadReferenceOptions({ ...input, valueTemplate: '{path}' }),
    ).rejects.toThrow(/unique row field/)
    fileRows(Array(10001).fill({ id: 'a' }))
    await expect(loadReferenceOptions(input)).rejects.toThrow(/10,000/)
    fileRows([{ id: 'x'.repeat(513) }])
    await expect(
      loadReferenceOptions({ ...input, valueTemplate: '{id}{id}' }),
    ).rejects.toThrow(/1,024/)
    fileRows([{ id: 1, category: 'x'.repeat(4097) }])
    await expect(loadReferenceOptions(input)).rejects.toThrow(/4,096/)
  })
  it('checks access to the localized path before fetching', async () => {
    mocks.schema.i18n = {
      scheme: 'files',
      default: 'en',
      locales: [{ code: 'en' }, { code: 'fr' }],
      path: {
        type: 'filename',
        position: 'suffix',
        default: 'omit',
        separator: '.',
      },
    }
    authorizeFile.mockRejectedValueOnce(new Error('denied'))
    await expect(
      loadReferenceOptions({ ...input, locale: 'fr' }),
    ).rejects.toThrow('denied')
    expect(authorizeFile).toHaveBeenCalledWith('static/topics.fr.json')
    expect(getFile).not.toHaveBeenCalled()
    await loadReferenceOptions({ ...input, locale: '../../other' })
    expect(getFile).toHaveBeenCalledWith('o', 'r', 'static/topics.json', 'main')
  })
  it('handles localized YAML fields, with the row primary as the default label and search', async () => {
    mocks.schema.i18n = {
      scheme: 'fields',
      default: 'en',
      locales: [{ code: 'en' }, { code: 'fr' }],
    }
    mocks.schema.format = 'yaml'
    mocks.schema.fields = [
      { name: 'category', type: 'string', localized: true },
      { name: 'id', type: 'string' },
    ]
    getFile.mockResolvedValue({
      sha: 'yaml',
      content: btoa('- id: dog\n  category: {en: Dog, fr: Chien}'),
    })
    const result = await loadReferenceOptions({
      ...input,
      locale: 'fr',
      query: 'chie',
      labelTemplate: '{name}',
      searchFields: ['name'],
    })
    expect(result.options).toEqual([{ label: 'Chien', value: 'dog' }])
  })
  it('rejects invalid roots, scalar rows, non-list targets and malformed cursors', async () => {
    for (const value of [{}, ['topic'], [null]]) {
      fileRows(value)
      await expect(loadReferenceOptions(input)).rejects.toThrow(/list|row/i)
    }
    fileRows([])
    expect((await loadReferenceOptions(input)).options).toEqual([])
    await expect(
      loadReferenceOptions({
        ...input,
        cursor: '{"directories":["elsewhere"],"offset":1}',
      }),
    ).rejects.toThrow(/continuation/)
    mocks.schema.list = false
    await expect(loadReferenceOptions(input)).rejects.toThrow(/list/)
  })
})

it('denies the resolved list file before any provider read even with reference access', async () => {
  const { readReferenceOptions } = await import('#/server/services/reference')
  const { createAccessPolicyGateway } = await import('#/server/access/policy')
  mocks.schema = {
    name: 'posts',
    type: 'file',
    path: 'data/topics.json',
    list: true,
    format: 'json',
  }
  const getFile = vi.fn()
  const requests: string[] = []
  const access = createAccessPolicyGateway({
    required: true,
    policy: {
      authorize: async (request) => {
        requests.push(request.operation + ':' + (request.target?.path ?? ''))
        return request.operation === 'reference.read'
          ? { allowed: true }
          : { allowed: false, reason: 'permission_denied' }
      },
    },
  })
  const services = {
    access,
    cacheDatabase: base.database,
    repositoryAccess: {
      resolve: async () => ({ tokenSource: 'installation', api: { getFile } }),
    },
  } as unknown as RequestServices
  await expect(
    readReferenceOptions(
      services,
      { ...base.user, name: 'User', emailVerified: true },
      {
        owner: 'o',
        repo: 'r',
        branch: 'main',
        collection: 'posts',
        valueTemplate: '{id}',
        labelTemplate: '{category}',
        query: '',
        searchFields: ['category'],
        selectedValues: [],
        cursor: undefined,
        locale: undefined,
      },
    ),
  ).rejects.toThrow()
  expect(requests).toEqual(['reference.read:', 'entry.read:data/topics.json'])
  expect(getFile).not.toHaveBeenCalled()
})
