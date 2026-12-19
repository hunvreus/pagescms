import { RepositoryProviderError } from '#/server/repository/provider'
import { normalizeConfiguration } from '#/shared/configuration'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import type { ContentFormat } from '#/shared/content-serialization'
import type { JsonObject } from '#/shared/json'
import type { Database } from '#/server/db/client'
import * as serialization from '#/shared/content-serialization'
import { parseContent, serializeContent } from '#/shared/content-serialization'
import {
  createStructuredEntry,
  createRawEntry,
  renameContentEntry,
  loadRawEntry,
  saveStructuredEntry,
  saveRawEntry,
} from './entry-editor'

const state = vi.hoisted((): { configuration: Record<string, unknown> } => ({
  configuration: {},
}))
vi.mock('#/server/cache/configuration', () => ({
  createConfigurationStore: () => ({
    get: async () => ({ object: state.configuration }),
  }),
}))
vi.mock('#/server/cache/repository', () => ({
  updateRepositoryCacheAfterMutation: vi.fn(),
}))

const scalarFields = [
  { name: 'title', type: 'string' },
  { name: 'text', type: 'text' },
  { name: 'body', type: 'rich-text' },
  { name: 'html', type: 'rich-text', options: { format: 'html' } },
  { name: 'code', type: 'code' },
  { name: 'count', type: 'number' },
  { name: 'enabled', type: 'boolean' },
  { name: 'date', type: 'date' },
  {
    name: 'status',
    type: 'select',
    options: { values: ['draft', 'published'] },
  },
  { name: 'image', type: 'image' },
  { name: 'file', type: 'file' },
  { name: 'reference', type: 'reference' },
  { name: 'uuid', type: 'uuid' },
]
const fields = [
  ...scalarFields,
  { name: 'details', type: 'object', fields: scalarFields },
  { name: 'rows', type: 'object', list: true, fields: scalarFields },
  {
    name: 'layout',
    type: 'block',
    list: true,
    blocks: [{ name: 'section', fields: scalarFields }],
  },
  {
    name: 'customBlock',
    type: 'block',
    blockKey: 'kind',
    blocks: [{ name: 'section', fields: scalarFields }],
  },
  { name: 'paragraphs', type: 'rich-text', list: true },
]
const scalar: JsonObject = {
  title: 'Entry title',
  text: 'Plain text\nSecond line',
  body: '**Markdown** body',
  html: '<p>HTML <strong>body</strong></p>',
  code: 'const answer = 42;',
  count: 0,
  enabled: false,
  date: '2026-10-12',
  status: 'published',
  image: '/images/image.png',
  file: '/images/file.txt',
  reference: 'other-entry',
  uuid: 'a13a268a-30cb-4fd4-8b27-8bb0daa388bf',
}
const content: JsonObject = {
  ...scalar,
  details: { ...scalar },
  rows: [{ ...scalar }, { ...scalar, title: 'New row' }],
  layout: [
    { ...scalar, _block: 'section' },
    { ...scalar, title: 'New block', _block: 'section' },
  ],
  customBlock: { ...scalar, kind: 'section' },
  paragraphs: ['First paragraph', '**New paragraph**'],
}

function setup(
  format: ContentFormat | 'raw',
  merge: boolean,
  rootList = false,
) {
  const files = new Map<string, { source: string; sha: string }>()
  const getFile = vi.fn(async (_owner: string, _repo: string, path: string) => {
    const file = files.get(path)
    if (!file) throw new Error(`Missing test file: ${path}`)
    return {
      sha: file.sha,
      content: Buffer.from(file.source).toString('base64'),
    }
  })
  const putFile = vi.fn(
    async (input: { path: string; content: string; sha?: string }) => {
      const sha = `saved-${files.size}-${Date.now()}`
      files.set(input.path, {
        source: Buffer.from(input.content, 'base64').toString('utf8'),
        sha,
      })
      return { path: input.path, sha, commitSha: 'commit-sha' }
    },
  )
  state.configuration = {
    settings: { content: { merge } },
    content: [
      {
        type: 'collection',
        name: 'entries',
        path: 'content',
        format,
        fields,
        ...(rootList ? { list: true } : {}),
        filename: 'created',
        filenameField: true,
      },
    ],
  }
  const input = {
    database: {} as Database,
    repositoryAccess: {
      resolve: vi
        .fn()
        .mockResolvedValue({ api: { getFile, putFile }, tokenSource: 'user' }),
    },
    user: {
      id: 'editor',
      email: 'editor@example.com',
      githubUsername: 'editor',
      name: 'Editor',
    },
    owner: 'owner',
    repo: 'repo',
    branch: 'main',
    name: 'entries',
  }
  return { input, files, putFile, getFile }
}

beforeEach(() => vi.clearAllMocks())

it.each([
  ['bundles/index.txt', 'content/archive/bundles/index.fr.txt'],
  ['/bundles/index.txt', 'content/bundles/index.fr.txt'],
])(
  'writes and authorizes the final localized path for raw template %s',
  async (filename, path) => {
    const { input, files, putFile } = setup('raw', false)
    state.configuration = normalizeConfiguration({
      i18n: { locales: ['en', 'fr'] },
      content: [
        {
          type: 'collection',
          name: 'entries',
          path: 'content',
          filename,
          i18n: {
            scheme: 'files',
            path: { type: 'filename', position: 'suffix' },
          },
        },
      ],
    })
    const request = {
      ...input,
      parent: 'content/archive',
      locale: 'fr',
      source: 'text',
    }
    const deny = vi.fn(async () => {
      throw new Error('Access denied')
    })
    await expect(
      createRawEntry({ ...request, authorizeWrite: deny }),
    ).rejects.toThrow('Access denied')
    expect(deny).toHaveBeenCalledWith(path)
    expect(putFile).not.toHaveBeenCalled()
    expect((await createRawEntry(request)).path).toBe(path)
    expect(files.get(path)?.source).toBe('text')
  },
)

it('anchors a localized date archive at the collection path when creating from a year folder', async () => {
  const { input, files } = setup('yaml-frontmatter', false)
  state.configuration = normalizeConfiguration({
    i18n: { locales: ['en', 'fr'] },
    content: [
      {
        type: 'collection',
        name: 'entries',
        path: 'content/posts',
        filename: {
          template: '/{year}/{month}/{year}-{month}-{day}-{primary}.md',
          field: 'create',
        },
        fields: [{ name: 'title', type: 'string' }],
        i18n: {
          scheme: 'files',
          path: { type: 'filename', position: 'suffix' },
        },
      },
    ],
  })
  const request = {
    ...input,
    parent: 'content/posts/2026',
    content: { title: 'Hello' },
    locale: 'fr',
  }
  vi.useFakeTimers()
  try {
    vi.setSystemTime(new Date('2026-11-27T12:00:00Z'))
    const path = 'content/posts/2026/11/2026-11-27-hello.fr.md'
    expect((await createStructuredEntry(request)).path).toBe(path)
    expect(files.has(path)).toBe(true)
    await expect(
      createStructuredEntry({ ...request, parent: 'other' }),
    ).rejects.toThrow('outside its configured root')
    expect(
      (await createStructuredEntry({ ...request, filename: 'manual.md' })).path,
    ).toBe('content/posts/2026/manual.fr.md')
  } finally {
    vi.useRealTimers()
  }
})

it.each([
  ['{primary}.json', 'guide.fr.json', 'guide-3.fr.json'],
  ['/{primary}/index.json', 'guide/index.fr.json', 'guide-3/index.fr.json'],
  ['{primary}/index.json', 'guide/index.fr.json', 'guide-3/index.fr.json'],
])(
  'keeps the primary field when %s needs a suffix',
  async (filename, original, next) => {
    const { input, files, putFile } = setup('json', false)
    state.configuration = normalizeConfiguration({
      i18n: { locales: ['en', 'fr'] },
      content: [
        {
          type: 'collection',
          name: 'entries',
          path: 'content',
          filename,
          view: { primary: 'slug' },
          fields: [
            { name: 'title', type: 'string' },
            { name: 'slug', type: 'string' },
          ],
          i18n: {
            scheme: 'files',
            path: { type: 'filename', position: 'suffix' },
          },
        },
      ],
    })
    const getMediaDirectory = vi.fn(async () => [
      { name: original.split('/')[0] },
      { name: next.split('/')[0].replace('-3', '-2') },
    ])
    const getRefSha = vi.fn(async () => 'current-revision')
    input.repositoryAccess.resolve.mockResolvedValue({
      api: { putFile, getRefSha, getMediaDirectory },
    })
    const request = {
      ...input,
      onConflict: 'suffix' as const,
      parent: filename.startsWith('/') ? 'content/other' : undefined,
      content: { title: 'A different title', slug: 'Guide' },
      locale: 'fr',
    }
    const first = await createStructuredEntry(request)
    expect(first.path).toBe('content/' + original)
    expect(getMediaDirectory).not.toHaveBeenCalled()
    const originalFile = files.get(first.path)
    const collision = new RepositoryProviderError(
      'Invalid request. "sha" was not supplied.',
      422,
    )
    putFile.mockRejectedValueOnce(collision)
    await expect(
      createStructuredEntry({ ...request, onConflict: undefined }),
    ).rejects.toThrow('An entry already exists')
    expect(getMediaDirectory).not.toHaveBeenCalled()
    putFile.mockRejectedValueOnce(collision)
    const authorizeWrite = vi.fn(async () => {})
    const copy = await createStructuredEntry({ ...request, authorizeWrite })
    expect(copy.path).toBe('content/' + next)
    expect(getMediaDirectory).toHaveBeenCalledWith(
      'owner',
      'repo',
      'current-revision',
      'content',
    )
    expect(authorizeWrite.mock.calls).toEqual([[first.path], [copy.path]])
    expect(files.get(first.path)).toBe(originalFile)
    expect(JSON.parse(files.get(copy.path)!.source)).toEqual(request.content)
    putFile.mockRejectedValueOnce(
      new RepositoryProviderError('branch is locked', 409),
    )
    await expect(createStructuredEntry(request)).rejects.toThrow(
      'branch is locked',
    )
    expect(getMediaDirectory).toHaveBeenCalledTimes(1)
  },
)

it.each([
  'nested/post.json',
  '/post.json',
  'a/../post.json',
  '../post.json',
  'a\\post.json',
])(
  'rejects manual create and rename paths %j before writing',
  async (filename) => {
    const { input, putFile } = setup('json', false)
    await expect(
      createStructuredEntry({ ...input, filename, content }),
    ).rejects.toThrow('without a folder path')
    await expect(
      createRawEntry({ ...input, filename, source: '{}' }),
    ).rejects.toThrow('without a folder path')
    await expect(
      renameContentEntry({
        ...input,
        filename,
        path: 'content/old.json',
        sha: 'sha',
      }),
    ).rejects.toThrow('without a folder path')
    expect(putFile).not.toHaveBeenCalled()
  },
)

describe('structured content persistence', () => {
  it('parses the saved file once and makes one PUT without branch-wide Git operations', async ({
    onTestFinished,
  }) => {
    const { input, files, putFile, getFile } = setup('json', false)
    files.set('content/example.json', {
      source: JSON.stringify(content),
      sha: 'original-file-sha',
    })
    const parse = vi.spyOn(serialization, 'parseContent')
    onTestFinished(() => {
      parse.mockRestore()
    })
    const result = await saveStructuredEntry({
      ...input,
      path: 'content/example.json',
      sha: 'original-file-sha',
      content,
    })
    expect(parse).toHaveBeenCalledOnce()
    expect(input.repositoryAccess.resolve).toHaveBeenCalledTimes(1)
    expect(putFile).toHaveBeenCalledTimes(1)
    expect(putFile).toHaveBeenCalledWith(
      expect.objectContaining({
        path: 'content/example.json',
        sha: 'original-file-sha',
      }),
    )
    expect(getFile).not.toHaveBeenCalled()
    expect(result.entry).toEqual(
      await loadRawEntry({ ...input, path: result.path }),
    )
  })

  it('validates a raw null document once before refusing a structured save', async ({
    onTestFinished,
  }) => {
    const { input, putFile } = setup('json', false)
    const parse = vi.spyOn(serialization, 'parseContent')
    onTestFinished(() => {
      parse.mockRestore()
    })
    await expect(
      saveRawEntry({
        ...input,
        path: 'content/example.json',
        sha: 'original-file-sha',
        source: 'null',
      }),
    ).rejects.toThrow('Expected a JSON object')
    expect(parse).toHaveBeenCalledOnce()
    expect(putFile).not.toHaveBeenCalled()
  })

  it('uses a custom message only when the repository allows it', async () => {
    const { input, putFile } = setup('json', false)
    await saveStructuredEntry({
      ...input,
      path: 'content/message.json',
      content,
      message: 'Custom audit message',
    })
    expect(putFile.mock.calls[0]?.[0]).toEqual(
      expect.objectContaining({
        message: expect.not.stringContaining('Custom audit message'),
      }),
    )
    state.configuration.settings = {
      commit: { allowCustomMessage: true },
      content: { merge: false },
    }
    await saveStructuredEntry({
      ...input,
      path: 'content/message.json',
      content,
      message: 'Custom audit message',
    })
    expect(putFile.mock.calls[1]?.[0]).toEqual(
      expect.objectContaining({ message: 'Custom audit message' }),
    )
  })

  it.each([
    'json',
    'yaml',
    'toml',
    'yaml-frontmatter',
    'json-frontmatter',
    'toml-frontmatter',
  ] as const)(
    'preserves all configured values in new and existing %s entries',
    async (format) => {
      for (const merge of [false, true]) {
        const { input, files } = setup(format, merge)
        const created = await createStructuredEntry({
          ...input,
          filename: 'created',
          content,
        })
        expect(input.repositoryAccess.resolve).toHaveBeenCalledTimes(1)
        const loaded = await loadRawEntry({ ...input, path: created.path })
        expect(created.entry).toEqual(loaded)
        expect(loaded.mode).toBe('structured')
        if (loaded.mode !== 'structured')
          throw new Error('Expected structured entry')
        expect(loaded.content).toEqual(content)
        expect(parseContent(loaded.source, { format })).toEqual(content)
        const changed = {
          ...content,
          body: 'Edited existing body',
          count: 5,
          enabled: true,
          layout: [
            { ...scalar, _block: 'section', body: 'Edited block' },
            {
              ...scalar,
              _block: 'section',
              body: 'New block after first save',
            },
          ],
        }
        await saveStructuredEntry({
          ...input,
          path: created.path,
          sha: loaded.sha,
          content: changed,
        })
        const reopened = await loadRawEntry({ ...input, path: created.path })
        if (reopened.mode !== 'structured')
          throw new Error('Expected structured entry')
        expect(reopened.content).toEqual(changed)
        expect(
          parseContent(files.get(created.path)!.source, { format }),
        ).toEqual(changed)
      }
    },
  )

  it.each(['json', 'yaml'] as const)(
    'preserves new and existing rows in root %s lists',
    async (format) => {
      const { input } = setup(format, true, true)
      const created = await createStructuredEntry({
        ...input,
        filename: 'list',
        content: [content],
      })
      const loaded = await loadRawEntry({ ...input, path: created.path })
      expect(loaded.mode).toBe('structured-list')
      if (loaded.mode !== 'structured-list')
        throw new Error('Expected structured list')
      await saveStructuredEntry({
        ...input,
        path: created.path,
        sha: loaded.sha,
        content: [content, { ...content, body: 'New root row' }],
      })
      const reopened = await loadRawEntry({ ...input, path: created.path })
      if (reopened.mode !== 'structured-list')
        throw new Error('Expected structured list')
      expect(reopened.content).toEqual([
        content,
        { ...content, body: 'New root row' },
      ])
    },
  )

  it('preserves unmanaged existing data with merge enabled while replacing block arrays', async () => {
    const { input, files } = setup('json', true)
    files.set('content/existing', {
      sha: 'old-sha',
      source: serializeContent(
        { ...content, unmanaged: 'Keep me' },
        { format: 'json' },
      ),
    })
    const changed = {
      ...content,
      layout: [{ ...scalar, _block: 'section', body: 'Replacement block' }],
    }
    await saveStructuredEntry({
      ...input,
      path: 'content/existing',
      sha: 'old-sha',
      content: changed,
    })
    expect(
      parseContent(files.get('content/existing')!.source, { format: 'json' }),
    ).toEqual({ ...changed, unmanaged: 'Keep me' })
  })
})

describe('localized content persistence', () => {
  function localized(localizedFields: unknown[], root = false, list = false) {
    const context = setup('json', false)
    state.configuration = normalizeConfiguration({
      i18n: { default: 'en', locales: ['en', 'fr'] },
      media: { input: 'public/images', output: '/images' },
      content: [
        {
          name: 'entries',
          type: 'collection',
          path: 'content',
          format: 'json',
          localized: root || undefined,
          list: list || undefined,
          i18n: { scheme: 'fields' },
          filename: '{primary}.json',
          filenameField: true,
          fields: localizedFields,
        },
      ],
    })
    return context
  }
  it('round trips localized media, empty values, unknown data and nested shared-list translations', async () => {
    const { input, files } = localized([
      { name: 'title', type: 'string', localized: true },
      { name: 'image', type: 'image', localized: true },
      { name: 'body', type: 'rich-text', localized: true },
      {
        name: 'rows',
        type: 'object',
        list: true,
        fields: [{ name: 'text', type: 'string', localized: true }],
      },
    ])
    const data = {
      title: { en: 'Hello', fr: '', xx: 'Keep' },
      image: { en: '/images/a.png' },
      body: { en: '![A](/images/a.png)', fr: '![A](/images/a.png)' },
      rows: [
        { text: { en: 'One', fr: 'Un' }, extra: 0 },
        { text: { en: 'Two', fr: 'Deux' } },
      ],
      unknown: false,
    }
    files.set('content/a.json', { source: JSON.stringify(data), sha: 'old' })
    const loaded = await loadRawEntry({ ...input, path: 'content/a.json' })
    if (loaded.mode === 'raw') throw new Error('Expected structured content')
    expect(loaded.content).toMatchObject({
      image: { en: 'public/images/a.png' },
      title: data.title,
    })
    const next = loaded.content as JsonObject
    next.rows = [...(next.rows as JsonObject[])].reverse()
    await saveStructuredEntry({
      ...input,
      path: 'content/a.json',
      sha: 'old',
      content: next,
    })
    expect(JSON.parse(files.get('content/a.json')!.source)).toEqual({
      ...data,
      rows: [data.rows[1], data.rows[0]],
    })
  })
  it.each([false, true])(
    'round trips a localized root (list=%s)',
    async (list) => {
      const { input, files } = localized(
        [{ name: 'title', type: 'string' }],
        true,
        list,
      )
      const data = list
        ? { en: [{ title: 'One', hidden: 0 }], fr: [], extra: { keep: true } }
        : {
            en: { title: 'Hello' },
            fr: { title: 'Bonjour' },
            extra: { keep: true },
          }
      files.set('content/a.json', { source: JSON.stringify(data), sha: 'old' })
      const loaded = await loadRawEntry({ ...input, path: 'content/a.json' })
      if (loaded.mode === 'raw') throw new Error('Expected structured content')
      expect(loaded.content).toEqual(data)
      await saveStructuredEntry({
        ...input,
        path: 'content/a.json',
        sha: 'old',
        content: loaded.content,
      })
      expect(JSON.parse(files.get('content/a.json')!.source)).toEqual(data)
    },
  )
  it('creates non-Latin filenames from the active locale', async () => {
    const { input, files } = localized([
      { name: 'title', type: 'string', localized: true },
    ])
    const result = await createStructuredEntry({
      ...input,
      locale: 'fr',
      content: { title: { fr: '你好' } },
    })
    expect(result.path).toBe('content/你好.json')
    expect(JSON.parse(files.get(result.path)!.source)).toEqual({
      title: { fr: '你好' },
    })
  })
  it('rejects malformed locale maps before writing, retaining them on read', async () => {
    const { input, files, putFile } = localized([
      { name: 'title', type: 'string', localized: true },
    ])
    files.set('content/a.json', { source: '{"title":null}', sha: 'old' })
    const loaded = await loadRawEntry({ ...input, path: 'content/a.json' })
    if (loaded.mode === 'raw') throw new Error('Expected structured content')
    expect(loaded.content).toEqual({ title: null })
    await expect(
      saveStructuredEntry({
        ...input,
        path: 'content/a.json',
        sha: 'old',
        content: loaded.content,
      }),
    ).rejects.toThrow(/keyed by locale/)
    expect(putFile).not.toHaveBeenCalled()
  })
})

describe('date persistence across entry read, save and reopen', () => {
  const at = {
    name: 'at',
    type: 'date',
    options: {
      time: true,
      format: "yyyy-MM-dd'T'HH:mm:ssXXX",
      timezone: 'Europe/Paris',
    },
  }
  const items = [
    { at: '2026-10-25T02:30:45.123456789+02:00' },
    { at: '2026-10-25T02:30:45.123456789+01:00' },
  ]
  const schemaFields = [
    { name: 'title', type: 'string' },
    at,
    { name: 'rows', type: 'object', list: true, fields: [at] },
    {
      name: 'layout',
      type: 'block',
      list: true,
      blocks: [{ name: 'event', fields: [at] }],
    },
    { name: 'dates', type: 'date', options: at.options, list: true },
    { name: 'missing', type: 'date' },
    { name: 'cleared', type: 'date' },
    { name: 'empty', type: 'date' },
  ]
  it.each([
    'json',
    'yaml',
    'toml',
    'json-frontmatter',
    'yaml-frontmatter',
    'toml-frontmatter',
  ] as const)(
    'keeps offset, precision, absent dates, arrays and blocks in %s',
    async (format) => {
      for (const merge of [true, false]) {
        const { input, files, getFile, putFile } = setup(format, merge)
        const path = 'content/dated.md'
        state.configuration = {
          settings: { content: { merge } },
          content: [
            {
              name: 'entries',
              type: 'collection',
              path: 'content',
              format,
              fields: schemaFields,
            },
          ],
        }
        const initial = {
          title: 'Old',
          at: '2026-05-12T00:30:45+02:00',
          rows: items,
          dates: items.map((v) => v.at),
          layout: items.map((item) => ({ ...item, _block: 'event' })),
          ...(format.startsWith('toml') ? {} : { cleared: null, empty: '' }),
        }
        const source = serializeContent(initial, { format })
        files.set(path, { source, sha: 'sha' })
        const loaded = await loadRawEntry({ ...input, path })
        if (loaded.mode !== 'structured') throw new Error('structured expected')
        expect(loaded.content).toMatchObject(initial)
        const changed = {
          ...loaded.content,
          title: 'New',
          rows: [...items].reverse(),
        }
        const saved = await saveStructuredEntry({
          ...input,
          path,
          sha: 'sha',
          content: changed,
        })
        expect(putFile).toHaveBeenCalledOnce()
        // Distinguishing existing null/empty dates from an explicit clear
        // needs the same revision check as preserving native TOML values.
        expect(getFile).toHaveBeenCalledTimes(2)
        expect(parseContent(saved.entry.source, { format })).toMatchObject({
          ...initial,
          title: 'New',
          rows: [...items].reverse(),
        })
        const reopened = await loadRawEntry({ ...input, path })
        expect(reopened).toMatchObject({ content: changed })
        expect(reopened).not.toHaveProperty('content.missing')
      }
    },
  )
  it('keeps native TOML dates on reorder with nanoseconds, a space separator, and comments', async () => {
    const { input, files } = setup('toml', false)
    const path = 'content/post.toml'
    state.configuration = {
      content: [
        {
          name: 'entries',
          type: 'collection',
          path: 'content',
          format: 'toml',
          fields: schemaFields,
        },
      ],
    }
    const source =
      'title = "Old"\n# 2000-01-01\n[[rows]]\nat = 2026-10-25 02:30:45.123456789+02:00\n[[rows]]\nat = 2026-10-25T02:30:45.123456789+01:00'
    files.set(path, { source, sha: 'sha' })
    const loaded = await loadRawEntry({ ...input, path })
    if (
      loaded.mode !== 'structured' ||
      !('rows' in loaded.content) ||
      !Array.isArray(loaded.content.rows)
    )
      throw new Error('Expected rows')
    const saved = await saveStructuredEntry({
      ...input,
      path,
      sha: 'sha',
      content: { title: 'New', rows: [...loaded.content.rows].reverse() },
    })
    expect(saved.entry.source).toContain(
      'at = 2026-10-25 02:30:45.123456789+02:00',
    )
    expect(saved.entry.source).toContain(
      'at = 2026-10-25T02:30:45.123456789+01:00',
    )
    expect(saved.entry.source.indexOf('+01:00')).toBeLessThan(
      saved.entry.source.indexOf('+02:00'),
    )
  })
  it('only carries over an existing floating clock from the same revision and field', async () => {
    const { input, putFile, files } = setup('json', false)
    const path = 'content/old.json'
    state.configuration = {
      content: [
        {
          name: 'entries',
          type: 'collection',
          path: 'content',
          format: 'json',
          fields: schemaFields,
        },
      ],
    }
    files.set(path, {
      source: JSON.stringify({ at: '2026-03-29T02:30' }),
      sha: 'sha',
    })
    const loaded = await loadRawEntry({ ...input, path })
    if (loaded.mode !== 'structured') throw Error('Expected structured')
    await expect(
      saveStructuredEntry({
        ...input,
        path,
        sha: 'sha',
        content: { at: { floatingDate: '2026-03-29T02:31' } },
      }),
    ).rejects.toThrow(/valid date/)
    await expect(
      saveStructuredEntry({
        ...input,
        path,
        sha: 'sha',
        content: { rows: [loaded.content] },
      }),
    ).rejects.toThrow(/skipped/)
    await expect(
      saveStructuredEntry({
        ...input,
        path,
        sha: 'wrong',
        content: loaded.content,
      }),
    ).rejects.toThrow(/saved while/)
    expect(putFile).not.toHaveBeenCalled()
    const save = await saveStructuredEntry({
      ...input,
      path,
      sha: 'sha',
      content: { ...loaded.content, title: 'New' },
    })
    expect(JSON.parse(save.entry.source)).toEqual({
      title: 'New',
      at: '2026-03-29T02:30',
    })
  })
  it('preserves distinct localized clocks through a title edit', async () => {
    const { input, files } = setup('json', false)
    const path = 'content/locales.json'
    state.configuration = normalizeConfiguration({
      i18n: { locales: ['en', 'fr'] },
      content: [
        {
          name: 'entries',
          type: 'collection',
          path: 'content',
          format: 'json',
          i18n: { scheme: 'fields' },
          fields: [
            { name: 'title', type: 'string' },
            { ...at, localized: true },
          ],
        },
      ],
    })
    const dates = { en: items[0].at, fr: items[1].at, retired: '2026-05-12' }
    files.set(path, {
      source: JSON.stringify({ title: 'Start', at: dates }),
      sha: 'sha',
    })
    const loaded = await loadRawEntry({ ...input, path })
    if (loaded.mode !== 'structured') throw Error('Expected structured')
    const saved = await saveStructuredEntry({
      ...input,
      path,
      sha: 'sha',
      content: { ...loaded.content, title: 'Finish' },
    })
    expect(JSON.parse(saved.entry.source)).toEqual({
      title: 'Finish',
      at: dates,
    })
  })
  it('refuses stale zone rules and invalid clocks before writing', async () => {
    const { input, putFile } = setup('json', false)
    state.configuration = {
      content: [
        {
          name: 'entries',
          type: 'collection',
          path: 'content',
          format: 'json',
          fields: schemaFields,
        },
      ],
    }
    for (const value of [
      '2026-03-29T02:30',
      '2026-10-25T02:30',
      { timezone: 'Europe/Paris', local: '2026-10-25T02:30', offset: 180 },
    ]) {
      await expect(
        saveStructuredEntry({
          ...input,
          path: 'content/a.json',
          sha: 'sha',
          content: { at: value },
        }),
      ).rejects.toThrow()
    }
    expect(putFile).not.toHaveBeenCalled()
  })
})

describe('date compatibility with existing content', () => {
  const format = "yyyy-MM-dd'T'HH:mm:ssXXX"
  const paris = { time: true, timezone: 'Europe/Paris' }
  function fixture(
    options: Record<string, unknown>,
    value: string,
    merge = false,
  ) {
    const setupData = setup('json', merge)
    const path = 'content/dated.json'
    state.configuration = normalizeConfiguration({
      settings: { content: { merge } },
      content: [
        {
          name: 'entries',
          path: 'content',
          type: 'collection',
          format: 'json',
          fields: [
            { name: 'title', type: 'string' },
            { name: 'at', type: 'date', options },
          ],
        },
      ],
    })
    setupData.files.set(path, {
      source: JSON.stringify({ title: 'Before', at: value }),
      sha: 'sha',
    })
    return { ...setupData, request: { ...setupData.input, path, sha: 'sha' } }
  }
  it.each([
    [{ format }, '2026-05-12'],
    [{ format: 'dd/MM/yyyy' }, '2026-05-12'],
    [paris, '2026-05-12'],
    [{ ...paris, step: 60, format }, '2026-04-17T13:41:33+02:00'],
    [{ time: true, format: "yyyy-MM-dd'T'HH:mm:ss" }, '2026-06-01T10:00'],
    [paris, '2026-03-29T02:30'],
  ] as const)(
    'round trips legacy values through string APIs %j %s',
    async (options, at) => {
      for (const merge of [true, false]) {
        const { request } = fixture(options, at, merge)
        const loaded = await loadRawEntry(request)
        if (loaded.mode !== 'structured') throw Error('expected structured')
        expect(loaded.content.at).toBe(at)
        const saved = await saveStructuredEntry({
          ...request,
          content: { ...loaded.content, title: 'After' },
        })
        expect(JSON.parse(saved.entry.source)).toEqual({ title: 'After', at })
        expect(await loadRawEntry(request)).toMatchObject({
          content: { title: 'After', at },
        })
      }
    },
  )
  it('matches the picker string against a custom stored date before checking step', async () => {
    const at = '01/06/2026 10:00:30'
    const { request } = fixture(
      { time: true, format: 'dd/MM/yyyy HH:mm:ss', step: 60 },
      at,
    )
    const loaded = await loadRawEntry(request)
    if (loaded.mode !== 'structured') throw Error('expected structured')
    expect(loaded.content.at).toBe('2026-06-01T10:00:30')
    const saved = await saveStructuredEntry({
      ...request,
      content: { ...loaded.content, title: 'After' },
    })
    expect(JSON.parse(saved.entry.source)).toEqual({ title: 'After', at })
  })
  it('still validates newly supplied off-step values', async () => {
    const { request } = fixture(
      { ...paris, format, step: 60 },
      '2026-04-17T13:41:33+02:00',
    )
    await expect(
      saveStructuredEntry({
        ...request,
        content: { at: '2026-04-17T13:41:34+02:00' },
      }),
    ).rejects.toThrow(/step/)
  })
  it('omits a cleared date and preserves the normal single PUT path', async () => {
    const { request, getFile } = fixture({}, '2026-01-01')
    const saved = await saveStructuredEntry({
      ...request,
      content: { title: 'After', at: '2026-02-02' },
    })
    expect(getFile).not.toHaveBeenCalled()
    const clear = await saveStructuredEntry({
      ...request,
      sha: saved.sha,
      content: { title: 'After', at: '' },
    })
    expect(JSON.parse(clear.entry.source)).toEqual({ title: 'After' })
  })
})
