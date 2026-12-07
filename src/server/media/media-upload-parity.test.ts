import { beforeEach, describe, expect, it, vi } from 'vitest'
import { prepareMediaUpload, uploadMedia } from './media'
import { MediaNotFoundError } from '#/shared/media-error'
import type { Database } from '#/server/db/client'
import type { RepositoryAccessService } from '#/server/access/repository'

const mocks = vi.hoisted(() => ({
  get: vi.fn(),
  write: vi.fn(),
  invalidate: vi.fn(),
  directUpload: undefined as
    | {
        initiate: ReturnType<typeof vi.fn>
        complete: ReturnType<typeof vi.fn>
        abort: ReturnType<typeof vi.fn>
      }
    | undefined,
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
    ...(mocks.directUpload ? { directUpload: mocks.directUpload } : {}),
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
  mocks.directUpload = undefined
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

it('returns a conflict instead of recreating when an approved buffered replacement disappeared', async () => {
  const path = 'assets/my-photo.png'
  mocks.write.mockRejectedValueOnce(new MediaNotFoundError(path))
  const authorizeReplace = vi.fn(async () => {})
  await expect(
    uploadMedia({
      ...input,
      expectedVersion: 'old-sha',
      authorizeReplace,
    }),
  ).rejects.toMatchObject({
    name: 'MediaUploadConflict',
    path,
    version: null,
  })
  expect(authorizeReplace).toHaveBeenCalledExactlyOnceWith(path)
  expect(mocks.write).toHaveBeenCalledTimes(1)
  expect(mocks.write.mock.calls[0][0]).toMatchObject({
    path,
    expectedVersion: 'old-sha',
    content: input.content,
  })
  expect(mocks.invalidate).not.toHaveBeenCalled()
})

describe('direct upload replacement and buffered upload guard', () => {
  it('initiates direct replacement with expectedVersion and update metadata', async () => {
    const initiate = vi.fn().mockResolvedValue({
      kind: 'post',
      url: 'https://uploads.example.test',
      fields: {},
      ticket: 't1',
    })
    mocks.directUpload = { initiate, complete: vi.fn(), abort: vi.fn() }
    const authorizeReplace = vi.fn(async () => {})
    const prepared = await prepareMediaUpload({
      ...input,
      expectedVersion: 'etag-1',
      authorizeReplace,
      size: 25 * 1024 * 1024,
      contentType: 'image/png',
    })
    expect(prepared.direct).not.toBeNull()
    await prepared.direct!('res-1')
    expect(authorizeReplace).toHaveBeenCalledWith('assets/my-photo.png')
    expect(initiate).toHaveBeenCalledWith(
      expect.objectContaining({
        path: 'assets/my-photo.png',
        expectedVersion: 'etag-1',
        size: 25 * 1024 * 1024,
        contentType: 'image/png',
        reservationId: 'res-1',
        metadata: expect.objectContaining({
          message: 'Update assets/my-photo.png (via Pages CMS)',
        }),
      }),
    )
  })

  it('returns a conflict instead of recreating when the direct replacement target disappeared', async () => {
    const path = 'assets/my-photo.png'
    const initiate = vi.fn().mockRejectedValueOnce(new MediaNotFoundError(path))
    mocks.directUpload = { initiate, complete: vi.fn(), abort: vi.fn() }
    const prepared = await prepareMediaUpload({
      ...input,
      expectedVersion: 'etag-1',
      authorizeReplace: vi.fn(async () => {}),
      size: 12,
      contentType: 'image/png',
    })
    await expect(prepared.direct!('res-2')).rejects.toMatchObject({
      name: 'MediaUploadConflict',
      path,
      version: null,
    })
    expect(initiate).toHaveBeenCalledTimes(1)
    expect(initiate.mock.calls[0][0]).toMatchObject({
      path,
      expectedVersion: 'etag-1',
      metadata: { message: `Update ${path} (via Pages CMS)` },
    })
  })

  it('rejects buffered uploadMedia calls for direct-upload storage', async () => {
    mocks.directUpload = {
      initiate: vi.fn(),
      complete: vi.fn(),
      abort: vi.fn(),
    }
    await expect(
      uploadMedia({
        ...input,
        expectedVersion: 'etag-1',
        authorizeReplace: vi.fn(async () => {}),
      }),
    ).rejects.toThrow('Direct upload is required for this media storage')
    expect(mocks.write).not.toHaveBeenCalled()
  })
})

describe('media size limits', () => {
  it('enforces custom runtime maxBytes on non-S3 initiation and buffered upload', async () => {
    const prepared = await prepareMediaUpload({
      ...input,
      size: 4000,
      contentType: 'image/png',
      maxBytes: 5000,
    })
    expect(prepared.maximumBytes).toBe(5000)

    await expect(
      prepareMediaUpload({
        ...input,
        size: 5001,
        contentType: 'image/png',
        maxBytes: 5000,
      }),
    ).rejects.toThrow('Media file exceeds the')

    await expect(
      uploadMedia({
        ...input,
        content: btoa('a'.repeat(5001)),
        maxBytes: 5000,
      }),
    ).rejects.toThrow('Media file exceeds the')
    expect(mocks.write).not.toHaveBeenCalled()
  })

  it('enforces media and field maxsize on both direct and buffered uploads', async () => {
    const initiate = vi.fn().mockResolvedValue({
      kind: 'post',
      url: 'https://uploads.example.test',
      fields: {},
      ticket: 't1',
    })
    mocks.directUpload = { initiate, complete: vi.fn(), abort: vi.fn() }
    mocks.get.mockResolvedValue({
      repositoryId: 42,
      object: {
        media: [
          {
            name: 'images',
            input: 'assets',
            output: '/assets',
            rename: 'safe',
            maxsize: 5 * 1024 * 1024,
          },
        ],
        content: [
          {
            type: 'collection',
            name: 'posts',
            path: 'posts',
            fields: [
              {
                name: 'cover',
                type: 'image',
                options: { media: 'images', maxsize: 2 * 1024 * 1024 },
              },
            ],
          },
        ],
      },
    })

    await expect(
      prepareMediaUpload({
        ...input,
        size: 2 * 1024 * 1024 + 1,
        contentType: 'image/png',
        field: { content: 'posts', path: ['cover'] },
      }),
    ).rejects.toThrow('Media file exceeds the 2 MB limit')
    expect(initiate).not.toHaveBeenCalled()

    await expect(
      prepareMediaUpload({
        ...input,
        size: 5 * 1024 * 1024 + 1,
        contentType: 'image/png',
      }),
    ).rejects.toThrow('Media file exceeds the 5 MB limit')
    expect(initiate).not.toHaveBeenCalled()

    await expect(
      prepareMediaUpload({
        ...input,
        size: 1024,
        contentType: 'image/png',
        field: { content: 'posts', path: ['missing'] },
      }),
    ).rejects.toThrow('Invalid media field target')

    const ok = await prepareMediaUpload({
      ...input,
      size: 2 * 1024 * 1024,
      contentType: 'image/png',
      field: { content: 'posts', path: ['cover'] },
    })
    await ok.direct!('res-size')
    expect(initiate).toHaveBeenCalledOnce()
  })
})
