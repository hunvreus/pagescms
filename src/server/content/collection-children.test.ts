import { expect, it, vi } from 'vitest'
import { createGitHubApi } from '../github/api'
import { checkCollectionChildren } from './collection-children'
import { DeploymentConfigurationSchema } from '#/shared/configuration-schema'
import type { ContentSchema } from '#/shared/configuration-content'

const schema: ContentSchema = {
  name: 'pages',
  type: 'collection',
  path: 'pages',
  extension: 'md',
  exclude: ['hidden.md'],
}
it('accepts a boolean checkChildren setting only', () => {
  const parse = (checkChildren: unknown) =>
    DeploymentConfigurationSchema.safeParse({
      content: [
        {
          name: 'pages',
          type: 'collection',
          path: 'pages',
          view: { layout: 'tree', checkChildren },
        },
      ],
    })
  expect(parse(true).error).toBeUndefined()
  expect(parse('yes').success).toBe(false)
})
it('checks child metadata in batches at the selected revision, without retrieving content', async () => {
  const fetcher = vi.fn(async (_url: RequestInfo | URL, init?: RequestInit) => {
    const { query, variables } = JSON.parse(String(init?.body))
    expect(variables.nodeId).toBe('node-1')
    expect(variables.exp0).toMatch(/^commit:pages\//)
    expect(query).toContain('entries { name type }')
    expect(query).not.toContain('text')
    return Response.json({
      data: {
        repository: {
          file0: { entries: [{ name: 'index.md', type: 'blob' }] },
          file1: { entries: [{ name: 'visible.md', type: 'blob' }] },
        },
      },
    })
  })
  const api = createGitHubApi('token', fetcher, 0, 0, {
    id: 1,
    nodeId: 'node-1',
  })
  const paths = Array.from({ length: 51 }, (_, i) => 'pages/' + i)
  const result = await checkCollectionChildren(
    api,
    'o',
    'r',
    'commit',
    schema,
    paths,
    'index.md',
    'nodes',
  )
  expect(fetcher).toHaveBeenCalledTimes(2)
  expect([...result]).toEqual([
    ['pages/0', false],
    ['pages/1', true],
    ['pages/50', false],
  ])
})
it('matches nested node visibility when folders are hidden', async () => {
  const api = createGitHubApi('token')
  vi.spyOn(api, 'getDirectoryMetadata').mockResolvedValue(
    new Map(
      ['a', 'b'].map((name) => [
        'pages/' + name,
        [{ name: 'child', type: 'dir' as const }],
      ]),
    ),
  )
  vi.spyOn(api, 'getFiles').mockResolvedValue([
    {
      type: 'file',
      name: 'index.md',
      path: 'pages/b/child/index.md',
      content: null,
      size: null,
      sha: null,
      downloadUrl: null,
    },
  ])
  const result = await checkCollectionChildren(
    api,
    'o',
    'r',
    'sha',
    schema,
    ['pages/a', 'pages/b'],
    'index.md',
    'all',
  )
  expect([...result]).toEqual([
    ['pages/a', false],
    ['pages/b', true],
  ])
  expect(api.getFiles).toHaveBeenCalledWith(
    'o',
    'r',
    'sha',
    ['pages/a/child/index.md', 'pages/b/child/index.md'],
    false,
  )
})
it('ignores other languages and leaves an unknown directory expandable on failure', async () => {
  const api = createGitHubApi('token')
  const metadata = vi.spyOn(api, 'getDirectoryMetadata').mockResolvedValue(
    new Map([
      [
        'pages/a',
        [
          { name: 'index.fr.md', type: 'file' },
          { name: 'about.en.md', type: 'file' },
          { name: 'hidden.fr.md', type: 'file' },
        ],
      ],
    ]),
  )
  const localized = {
    ...schema,
    i18n: {
      scheme: 'files',
      locales: [{ code: 'fr' }, { code: 'en' }],
      default: 'en',
      path: {
        type: 'filename',
        position: 'suffix',
        separator: '.',
        default: 'explicit',
      },
    },
  }
  const check = () =>
    checkCollectionChildren(
      api,
      'o',
      'r',
      'sha',
      localized,
      ['pages/a'],
      'index.md',
      'nodes',
      'fr',
    )
  expect([...(await check())]).toEqual([['pages/a', false]])
  metadata.mockRejectedValueOnce(new Error('unavailable'))
  expect((await check()).size).toBe(0)
})
