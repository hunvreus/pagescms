import { beforeEach, describe, expect, it, vi } from 'vitest'
import { prepareMediaUpload, uploadMedia } from './media'
import { MediaNotFoundError, MediaUploadConflict } from '#/shared/media-error'
import type { Database } from '#/server/db/client'
import type { RepositoryAccessService } from '#/server/access/repository'

const mocks = vi.hoisted(() => ({
  get: vi.fn(),
  write: vi.fn(),
  invalidate: vi.fn(),
}))
vi.mock('#/server/cache/configuration', () => ({
  createConfigurationStore: () => ({ get: mocks.get }),
}))
vi.mock('#/server/cache/directory', () => ({
  createDirectoryCache: () => ({}),
  invalidateDirectoryCacheAfterMutation: mocks.invalidate,
}))
vi.mock('#/server/cache/repository', () => ({
  updateRepositoryCacheAfterMutation: vi.fn(),
}))
vi.mock('./provider', () => ({
  createGitHubMediaStorage: () => ({
    capabilities: { replace: true },
    write: mocks.write,
  }),
  createDirectMediaDelivery: () => ({}),
  resolveMediaProvider: ({
    fallbackStorage,
  }: {
    fallbackStorage: unknown
  }) => ({ storage: fallbackStorage, delivery: {} }),
}))
const input = {
  database: {} as Database,
  repositoryAccess: {
    resolve: async () => ({ api: {} }),
  } as unknown as RepositoryAccessService,
  user: {
    id: 'user',
    email: 'user@example.com',
    name: 'User',
    githubUsername: null,
  },
  owner: 'pagescms',
  repo: 'Test',
  branch: 'main',
  name: 'images',
  parent: 'assets',
  filename: 'My Photo.PNG',
  content: 'eA==',
  idempotencyKey: 'upload-one',
}
beforeEach(() => {
  vi.clearAllMocks()
  mocks.get.mockResolvedValue({
    repositoryId: 42,
    object: {
      media: [
        { name: 'images', input: 'assets', output: '/assets', rename: 'safe' },
      ],
    },
  })
  mocks.write.mockImplementation(async ({ path }: { path: string }) => ({
    path,
    revision: 'sha',
  }))
})
describe('media upload policy parity', () => {
  it('applies source defaults and honors explicit field overrides', async () => {
    expect((await uploadMedia(input)).path).toBe('assets/my-photo.png')
    expect((await uploadMedia({ ...input, rename: false })).path).toBe(
      'assets/My Photo.PNG',
    )
  })
  it.each(['github.com', 'local:/workspace/repo'])(
    'invalidates the provider source that owns the uploaded file: %s',
    async (source) => {
      await uploadMedia({
        ...input,
        repositoryAccess: {
          resolve: async () => ({ api: { source } }),
        } as unknown as RepositoryAccessService,
      })
      expect(mocks.invalidate).toHaveBeenCalledExactlyOnceWith(
        input.database,
        input.owner,
        input.repo,
        input.branch,
        ['assets/my-photo.png'],
        'sha',
        source,
        42,
      )
    },
  )
  it('uses the same random path for initiation and server upload', async () => {
    const prepared = await prepareMediaUpload({
      ...input,
      rename: 'random',
      size: 1,
      contentType: 'image/png',
    })
    expect((await uploadMedia({ ...input, rename: 'random' })).path).toBe(
      prepared.path,
    )
    expect(prepared.path).toMatch(/^assets\/[a-f0-9]{24}\.png$/)
  })
})

it('checks Replace for the confined destination on the actual upload before writing', async () => {
  const authorizeReplace = vi
    .fn()
    .mockRejectedValueOnce(new Error('Access denied'))
    .mockResolvedValue(undefined)
  const replacement = {
    ...input,
    expectedVersion: 'listed-sha',
    authorizeReplace,
  }
  await expect(uploadMedia(replacement)).rejects.toThrow('Access denied')
  expect(authorizeReplace).toHaveBeenCalledWith('assets/my-photo.png')
  expect(mocks.write).not.toHaveBeenCalled()
  await uploadMedia(replacement)
  expect(mocks.write).toHaveBeenCalledWith(
    expect.objectContaining({
      path: 'assets/my-photo.png',
      expectedVersion: 'listed-sha',
    }),
  )
})

it('creates once without a revision when the approved file disappeared', async () => {
  const path = 'assets/my-photo.png'
  mocks.write.mockRejectedValueOnce(new MediaNotFoundError(path))
  const authorizeReplace = vi.fn(async () => {})
  const result = await uploadMedia({
    ...input,
    expectedVersion: 'old-sha',
    authorizeReplace,
  })
  expect(result.path).toBe(path)
  expect(authorizeReplace).toHaveBeenCalledExactlyOnceWith(path)
  const [replace, create] = mocks.write.mock.calls.map(([request]) => request)
  expect(replace).toMatchObject({
    path,
    expectedVersion: 'old-sha',
    content: input.content,
  })
  expect(create).toMatchObject({ path, content: input.content })
  expect(create).not.toHaveProperty('expectedVersion')
  expect(create.metadata.message).not.toBe(replace.metadata.message)
  expect(mocks.invalidate).toHaveBeenCalledTimes(1)
})

it('returns the new occupant for review when a create-only retry loses the name', async () => {
  const path = 'assets/my-photo.png'
  const winner = new MediaUploadConflict(path, 'new-owner-sha')
  mocks.write
    .mockRejectedValueOnce(new MediaNotFoundError(path))
    .mockRejectedValueOnce(winner)
  await expect(
    uploadMedia({
      ...input,
      expectedVersion: 'old-sha',
      authorizeReplace: vi.fn(),
    }),
  ).rejects.toBe(winner)
  expect(mocks.write).toHaveBeenCalledTimes(2)
  expect(mocks.write.mock.calls[1][0]).not.toHaveProperty('expectedVersion')
  expect(mocks.invalidate).not.toHaveBeenCalled()
})
