import { ApiAccountChangedError } from '#/client/api'
import { MediaUploadConflict } from '#/shared/media-error'
import { afterEach, describe, expect, it, vi } from 'vitest'

import {
  MEDIA_UPLOAD_LIMIT,
  MediaUploadError,
  uploadMediaFiles,
  validateMediaUpload,
} from './media-upload'

const mediaFunctions = vi.hoisted(() => ({
  abortMediaUpload: vi.fn(),
  renewMediaUpload: vi.fn(),
  confirmMediaUpload: vi.fn(),
  createMedia: vi.fn(),
  initiateMediaUpload: vi.fn(),
}))

vi.mock('#/client/api/media', () => mediaFunctions)

const notifications = vi.hoisted(() => ({
  loading: vi.fn(
    (
      _title: string,
      _options: { action?: { props: { onClick: () => void } } },
    ) => 'batch',
  ),
  message: vi.fn(),
  success: vi.fn(),
  error: vi.fn(),
  dismiss: vi.fn(),
}))
vi.mock('sonner', () => ({ toast: notifications }))

const coordinates = {
  owner: 'owner',
  repo: 'repo',
  branch: 'main',
  name: 'media',
}

afterEach(() => {
  vi.useRealTimers()
  vi.restoreAllMocks()
  vi.clearAllMocks()
})

describe('validateMediaUpload', () => {
  it('matches file extensions case-insensitively', () => {
    expect(() =>
      validateMediaUpload({ name: 'Photo.JPG', size: 10 }, ['jpg']),
    ).not.toThrow()
  })

  it('rejects disallowed extensions', () => {
    expect(() =>
      validateMediaUpload({ name: 'document.pdf', size: 10 }, ['jpg']),
    ).toThrow('document.pdf uses a disallowed file extension')
  })

  it('rejects files exceeding configured maxsize', () => {
    expect(() =>
      validateMediaUpload(
        { name: 'hero.png', size: 2 * 1024 * 1024 + 1 },
        ['png'],
        2 * 1024 * 1024,
      ),
    ).toThrow('hero.png exceeds the 2 MB limit')
    expect(() =>
      validateMediaUpload(
        { name: 'hero.png', size: 2 * 1024 * 1024 },
        ['png'],
        2 * 1024 * 1024,
      ),
    ).not.toThrow()
  })
})

function largeVideo() {
  const file = new File(['video'], 'large.mp4', { type: 'video/mp4' })
  return Object.defineProperty(file, 'size', { value: MEDIA_UPLOAD_LIMIT + 1 })
}

it('rejects oversized API uploads before encoding the file', async () => {
  mediaFunctions.initiateMediaUpload.mockResolvedValue({ kind: 'server' })
  await expect(
    uploadMediaFiles({ coordinates, files: [largeVideo()], path: 'videos' }),
  ).rejects.toThrow('large.mp4 exceeds the 20 MB limit')
  expect(mediaFunctions.createMedia).not.toHaveBeenCalled()
})

it('enforces server-supplied maximumBytes and forwards field target during upload', async () => {
  const file = new File(['photo'], 'hero.png', { type: 'image/png' })
  Object.defineProperty(file, 'size', { value: 4 * 1024 * 1024 })
  mediaFunctions.initiateMediaUpload.mockResolvedValueOnce({
    kind: 'server',
    maximumBytes: 3 * 1024 * 1024,
  })
  await expect(
    uploadMediaFiles({
      coordinates,
      files: [file],
      path: 'images',
      field: { content: 'posts', path: ['cover'] },
    }),
  ).rejects.toThrow('hero.png exceeds the 3 MB limit')
  expect(mediaFunctions.initiateMediaUpload).toHaveBeenCalledWith(
    expect.objectContaining({
      field: { content: 'posts', path: ['cover'] },
    }),
  )
  expect(mediaFunctions.createMedia).not.toHaveBeenCalled()
})

describe('uploadMediaFiles direct uploads', () => {
  it('lets storage accept files above the API limit', async () => {
    const path = 'videos/large.mp4'
    mediaFunctions.initiateMediaUpload.mockResolvedValue({
      kind: 'direct',
      path,
      plan: {
        kind: 'post',
        url: 'https://uploads.example.test',
        fields: {},
        ticket: 'ticket',
      },
    })
    vi.spyOn(globalThis, 'fetch').mockResolvedValue(
      new Response(null, { status: 204 }),
    )
    mediaFunctions.confirmMediaUpload.mockResolvedValue({ path })

    await expect(
      uploadMediaFiles({ coordinates, files: [largeVideo()], path: 'videos' }),
    ).resolves.toEqual([path])
    expect(mediaFunctions.confirmMediaUpload).toHaveBeenCalledOnce()
    expect(mediaFunctions.createMedia).not.toHaveBeenCalled()
  })

  it('aborts a direct upload when the object transfer fails', async () => {
    mediaFunctions.initiateMediaUpload.mockResolvedValue({
      kind: 'direct',
      path: 'images/photo.jpg',
      plan: {
        kind: 'post',
        url: 'https://uploads.example.test',
        fields: {},
        ticket: 'ticket',
      },
    })
    vi.spyOn(globalThis, 'fetch').mockResolvedValue(
      new Response(null, { status: 503 }),
    )

    await expect(
      uploadMediaFiles({
        coordinates,
        files: [new File(['photo'], 'photo.jpg', { type: 'image/jpeg' })],
        path: 'images',
      }),
    ).rejects.toThrow('photo.jpg failed with status 503')

    expect(fetch).toHaveBeenCalledWith(
      'https://uploads.example.test',
      expect.objectContaining({ redirect: 'error' }),
    )
    expect(mediaFunctions.abortMediaUpload).toHaveBeenCalledOnce()
    expect(mediaFunctions.confirmMediaUpload).not.toHaveBeenCalled()
  })

  it('does not abort an uploaded object when confirmation fails', async () => {
    vi.useFakeTimers()
    mediaFunctions.initiateMediaUpload.mockResolvedValue({
      kind: 'direct',
      path: 'images/photo.jpg',
      plan: {
        kind: 'post',
        url: 'https://uploads.example.test',
        fields: {},
        ticket: 'ticket',
      },
    })
    vi.spyOn(globalThis, 'fetch').mockResolvedValue(
      new Response(null, { status: 204 }),
    )
    mediaFunctions.confirmMediaUpload.mockRejectedValue(
      new Error('confirmation unavailable'),
    )

    const result = uploadMediaFiles({
      coordinates,
      files: [new File(['photo'], 'photo.jpg', { type: 'image/jpeg' })],
      path: 'images',
    })
    const rejection = expect(result).rejects.toThrow('confirmation unavailable')
    await vi.runAllTimersAsync()

    await rejection
    expect(mediaFunctions.confirmMediaUpload).toHaveBeenCalledTimes(3)
    expect(mediaFunctions.abortMediaUpload).not.toHaveBeenCalled()
  })

  it('recovers when idempotent confirmation succeeds on retry', async () => {
    vi.useFakeTimers()
    mediaFunctions.initiateMediaUpload.mockResolvedValue({
      kind: 'direct',
      path: 'images/photo.jpg',
      plan: {
        kind: 'post',
        url: 'https://uploads.example.test',
        fields: {},
        ticket: 'ticket',
      },
    })
    vi.spyOn(globalThis, 'fetch').mockResolvedValue(
      new Response(null, { status: 204 }),
    )
    mediaFunctions.confirmMediaUpload
      .mockRejectedValueOnce(new Error('confirmation unavailable'))
      .mockResolvedValueOnce({ path: 'images/photo.jpg' })

    const result = uploadMediaFiles({
      coordinates,
      files: [new File(['photo'], 'photo.jpg', { type: 'image/jpeg' })],
      path: 'images',
    })
    await vi.runAllTimersAsync()

    await expect(result).resolves.toEqual(['images/photo.jpg'])
    expect(mediaFunctions.confirmMediaUpload).toHaveBeenCalledTimes(2)
    expect(mediaFunctions.abortMediaUpload).not.toHaveBeenCalled()
  })

  it('replaces a 25 MiB file via direct multipart upload without calling createMedia', async () => {
    const file = new File(['video-bytes'], 'clip.mp4', { type: 'video/mp4' })
    const size = 25 * 1024 * 1024
    Object.defineProperty(file, 'size', { value: size })
    const sliceSpy = vi.spyOn(file, 'slice')

    mediaFunctions.initiateMediaUpload.mockResolvedValue({
      kind: 'direct',
      path: 'videos/clip.mp4',
      plan: {
        kind: 'multipart',
        ticket: 'replace-multipart-ticket',
        partSize: 10 * 1024 * 1024,
        parts: [
          { number: 1, url: 'https://bucket.example.test/part-1' },
          { number: 2, url: 'https://bucket.example.test/part-2' },
          { number: 3, url: 'https://bucket.example.test/part-3' },
        ],
      },
    })
    const transfer = vi
      .spyOn(globalThis, 'fetch')
      .mockImplementation(async (url) => {
        const part = String(url).slice(-1)
        return new Response(null, {
          status: 200,
          headers: { etag: `"etag-${part}"` },
        })
      })
    mediaFunctions.confirmMediaUpload.mockResolvedValue({
      path: 'videos/clip.mp4',
      version: 'v2',
    })
    const resolveConflict = vi.fn().mockResolvedValue({ action: 'replace' })

    await expect(
      uploadMediaFiles({
        coordinates,
        path: 'videos',
        files: [file],
        directory: {
          entries: [{ name: 'clip.mp4', type: 'file', sha: 'v1' }],
          media: { capabilities: { replace: true } },
        },
        resolveConflict,
      }),
    ).resolves.toEqual(['videos/clip.mp4'])

    expect(resolveConflict).toHaveBeenCalledWith(
      expect.objectContaining({ filename: 'clip.mp4', canReplace: true }),
    )
    expect(mediaFunctions.initiateMediaUpload).toHaveBeenCalledWith(
      expect.objectContaining({
        expectedVersion: 'v1',
        filename: 'clip.mp4',
        size,
      }),
    )
    expect(sliceSpy).toHaveBeenCalledTimes(3)
    expect(transfer).toHaveBeenCalledTimes(3)
    expect(mediaFunctions.confirmMediaUpload).toHaveBeenCalledWith(
      expect.objectContaining({
        path: 'videos/clip.mp4',
        ticket: 'replace-multipart-ticket',
        parts: expect.arrayContaining([
          { number: 1, etag: '"etag-1"' },
          { number: 2, etag: '"etag-2"' },
          { number: 3, etag: '"etag-3"' },
        ]),
      }),
    )
    expect(mediaFunctions.createMedia).not.toHaveBeenCalled()
  })

  it('replaces a small file directly and never falls back to createMedia when direct initiation fails', async () => {
    const file = new File(['small'], 'photo.jpg', { type: 'image/jpeg' })
    mediaFunctions.initiateMediaUpload.mockResolvedValueOnce({
      kind: 'direct',
      path: 'images/photo.jpg',
      plan: {
        kind: 'post',
        url: 'https://bucket.example.test/post',
        fields: { key: 'staged' },
        ticket: 'replace-post-ticket',
      },
    })
    vi.spyOn(globalThis, 'fetch').mockResolvedValueOnce(
      new Response(null, { status: 204 }),
    )
    mediaFunctions.confirmMediaUpload.mockResolvedValueOnce({
      path: 'images/photo.jpg',
      version: 'v2',
    })

    await expect(
      uploadMediaFiles({
        coordinates,
        path: 'images',
        files: [file],
        directory: {
          entries: [{ name: 'photo.jpg', type: 'file', sha: 'v1' }],
          media: { capabilities: { replace: true } },
        },
        resolveConflict: vi.fn().mockResolvedValue({ action: 'replace' }),
      }),
    ).resolves.toEqual(['images/photo.jpg'])

    expect(mediaFunctions.initiateMediaUpload).toHaveBeenCalledWith(
      expect.objectContaining({ expectedVersion: 'v1', filename: 'photo.jpg' }),
    )
    expect(mediaFunctions.createMedia).not.toHaveBeenCalled()

    mediaFunctions.initiateMediaUpload.mockRejectedValueOnce(
      new Error(
        'The storage provider does not support conditional direct uploads',
      ),
    )
    await expect(
      uploadMediaFiles({
        coordinates,
        path: 'images',
        files: [file],
        directory: {
          entries: [{ name: 'photo.jpg', type: 'file', sha: 'v2' }],
          media: { capabilities: { replace: true } },
        },
        resolveConflict: vi.fn().mockResolvedValue({ action: 'replace' }),
      }),
    ).rejects.toThrow(
      'The storage provider does not support conditional direct uploads',
    )
    expect(mediaFunctions.createMedia).not.toHaveBeenCalled()
  })
})

it('reports a partial batch and preserves confirmed files when a later upload fails', async () => {
  mediaFunctions.initiateMediaUpload.mockResolvedValue({
    kind: 'direct',
    path: 'images/Photo.JPG',
    plan: {
      kind: 'post',
      url: 'https://uploads.example.test',
      fields: {},
      ticket: 'ticket',
    },
  })
  vi.spyOn(globalThis, 'fetch').mockResolvedValue(
    new Response(null, { status: 204 }),
  )
  mediaFunctions.confirmMediaUpload.mockResolvedValue({
    path: 'images/Photo.JPG',
  })
  const onUploaded = vi.fn()
  const failure = await uploadMediaFiles({
    coordinates,
    onUploaded,
    extensions: ['JPG'],
    files: [new File(['a'], 'Photo.JPG'), new File(['b'], 'bad.pdf')],
    path: 'images',
  }).catch((error) => error)
  expect(failure).toBeInstanceOf(MediaUploadError)
  expect(failure.paths).toEqual(['images/Photo.JPG'])
  expect(onUploaded).toHaveBeenCalledOnce()
  expect(onUploaded).toHaveBeenCalledWith(
    { path: 'images/Photo.JPG' },
    expect.objectContaining({ name: 'Photo.JPG' }),
    0,
  )
  expect(notifications.error).toHaveBeenCalledWith(
    '1 of 2 files uploaded',
    expect.objectContaining({
      id: 'batch',
      description: 'bad.pdf uses a disallowed file extension',
    }),
  )
  expect(notifications.success).not.toHaveBeenCalled()
})

it('updates one batch notification through completion', async () => {
  mediaFunctions.initiateMediaUpload.mockResolvedValue({
    kind: 'direct',
    path: 'images/photo.jpg',
    plan: {
      kind: 'post',
      url: 'https://uploads.example.test',
      fields: {},
      ticket: 'ticket',
    },
  })
  vi.spyOn(globalThis, 'fetch').mockResolvedValue(
    new Response(null, { status: 204 }),
  )
  mediaFunctions.confirmMediaUpload.mockResolvedValue({
    path: 'images/photo.jpg',
  })
  await uploadMediaFiles({
    coordinates,
    files: [new File(['a'], 'a.jpg'), new File(['b'], 'b.jpg')],
    path: 'images',
  })
  expect(notifications.loading).toHaveBeenCalledWith(
    'Uploading 2 of 2 files…',
    { id: 'batch' },
  )
  expect(notifications.success).toHaveBeenCalledWith('2 files uploaded', {
    id: 'batch',
  })
})

it('a local acknowledgement error never retries or fails a confirmed upload', async () => {
  mediaFunctions.initiateMediaUpload.mockResolvedValue({
    kind: 'direct',
    path: 'images/photo.jpg',
    plan: {
      kind: 'post',
      url: 'https://uploads.example.test',
      fields: {},
      ticket: 'ticket',
    },
  })
  vi.spyOn(globalThis, 'fetch').mockResolvedValue(
    new Response(null, { status: 204 }),
  )
  mediaFunctions.confirmMediaUpload.mockResolvedValue({
    path: 'images/photo.jpg',
    version: 'confirmed-version',
    revision: null,
  })
  vi.spyOn(console, 'warn').mockImplementation(() => {})
  const onUploaded = vi.fn(() => {
    throw new Error('local view failed')
  })
  await expect(
    uploadMediaFiles({
      coordinates,
      files: [new File(['photo'], 'photo.jpg')],
      path: 'images',
      onUploaded,
    }),
  ).resolves.toEqual(['images/photo.jpg'])
  expect(mediaFunctions.confirmMediaUpload).toHaveBeenCalledOnce()
  expect(onUploaded).toHaveBeenCalledOnce()
  expect(notifications.success).toHaveBeenCalled()
  expect(notifications.error).not.toHaveBeenCalled()
})

it('stops a batch before another file can be written using a different signed-in account', async () => {
  let active = true
  mediaFunctions.initiateMediaUpload.mockResolvedValue({
    kind: 'direct',
    path: 'images/first.jpg',
    plan: {
      kind: 'post',
      url: 'https://uploads.example.test',
      fields: {},
      ticket: 'ticket',
    },
  })
  vi.spyOn(globalThis, 'fetch').mockResolvedValue(
    new Response(null, { status: 204 }),
  )
  mediaFunctions.confirmMediaUpload.mockResolvedValue({
    path: 'images/first.jpg',
    version: 'v1',
    revision: null,
  })
  const result = await uploadMediaFiles({
    coordinates,
    files: [new File(['a'], 'first.jpg'), new File(['b'], 'second.jpg')],
    path: 'images',
    isActive: () => active,
    onUploaded: () => {
      active = false
    },
  }).catch((error) => error)
  expect(result).toBeInstanceOf(MediaUploadError)
  expect(result.paths).toEqual(['images/first.jpg'])
  expect(mediaFunctions.initiateMediaUpload).toHaveBeenCalledOnce()
  expect(notifications.success).not.toHaveBeenCalled()
  expect(notifications.error).not.toHaveBeenCalled()
  expect(notifications.dismiss).toHaveBeenCalledWith('batch')
})
it('never confirms an object under a new account after its transfer finishes', async () => {
  let active = true
  mediaFunctions.initiateMediaUpload.mockResolvedValue({
    kind: 'direct',
    path: 'images/first.jpg',
    plan: {
      kind: 'post',
      url: 'https://uploads.example.test',
      fields: {},
      ticket: 'ticket',
    },
  })
  vi.spyOn(globalThis, 'fetch').mockImplementation(async () => {
    active = false
    return new Response(null, { status: 204 })
  })
  await expect(
    uploadMediaFiles({
      coordinates,
      files: [new File(['a'], 'first.jpg')],
      path: 'images',
      isActive: () => active,
    }),
  ).rejects.toThrow('signed-in account changed')
  expect(mediaFunctions.confirmMediaUpload).not.toHaveBeenCalled()
  expect(mediaFunctions.abortMediaUpload).not.toHaveBeenCalled()
  expect(notifications.error).not.toHaveBeenCalled()
})

it('rejects uploads for an empty allowed set but permits an absent restriction', () => {
  const file = { name: 'file.txt', size: 1 }
  expect(() => validateMediaUpload(file, [])).toThrow('disallowed')
  expect(() => validateMediaUpload(file)).not.toThrow()
})

it('rejects redirects for multipart uploads as well as form uploads', async () => {
  mediaFunctions.initiateMediaUpload.mockResolvedValue({
    kind: 'direct',
    path: 'images/photo.jpg',
    plan: {
      kind: 'multipart',
      ticket: 'ticket',
      partSize: 5,
      parts: [{ number: 1, url: 'https://uploads.example.test/part-1' }],
    },
  })
  const transfer = vi
    .spyOn(globalThis, 'fetch')
    .mockRejectedValue(new TypeError('redirect blocked'))
  await expect(
    uploadMediaFiles({
      coordinates,
      files: [new File(['photo'], 'photo.jpg')],
      path: 'images',
    }),
  ).rejects.toThrow('redirect blocked')
  expect(transfer).toHaveBeenCalledWith(
    'https://uploads.example.test/part-1',
    expect.objectContaining({ method: 'PUT', redirect: 'error' }),
  )
  expect(mediaFunctions.abortMediaUpload).toHaveBeenCalledOnce()
})

it('releases the direct upload and prompts once when the destination is taken during transfer', async () => {
  mediaFunctions.initiateMediaUpload.mockResolvedValue({
    kind: 'direct',
    path: 'images/photo.jpg',
    plan: {
      kind: 'post',
      url: 'https://uploads.example.test',
      fields: {},
      ticket: 'ticket',
    },
  })
  vi.spyOn(globalThis, 'fetch').mockResolvedValue(
    new Response(null, { status: 204 }),
  )
  mediaFunctions.confirmMediaUpload.mockRejectedValueOnce(
    new MediaUploadConflict('images/photo.jpg', 'other'),
  )
  const resolveConflict = vi.fn().mockResolvedValue({ action: 'skip' })
  await expect(
    uploadMediaFiles({
      coordinates,
      files: [new File(['photo'], 'photo.jpg')],
      path: 'images',
      directory: { entries: [], media: { capabilities: { replace: false } } },
      resolveConflict,
    }),
  ).resolves.toEqual([])
  expect(mediaFunctions.confirmMediaUpload).toHaveBeenCalledTimes(1)
  expect(mediaFunctions.abortMediaUpload).toHaveBeenCalledTimes(1)
  expect(resolveConflict).toHaveBeenCalledWith({
    filename: 'photo.jpg',
    canReplace: false,
    moreConflicts: false,
    changed: false,
  })
})

it('reports failed filenames together after attempting later files', async () => {
  mediaFunctions.initiateMediaUpload
    .mockRejectedValueOnce(new Error('Access denied'))
    .mockResolvedValueOnce({
      kind: 'direct',
      path: 'images/good.jpg',
      plan: {
        kind: 'post',
        url: 'https://uploads.example.test',
        fields: {},
        ticket: 'ticket',
      },
    })
  vi.spyOn(globalThis, 'fetch').mockResolvedValue(
    new Response(null, { status: 204 }),
  )
  mediaFunctions.confirmMediaUpload.mockResolvedValueOnce({
    path: 'images/good.jpg',
    version: 'v1',
  })
  const onFailed = vi.fn()
  const failure = await uploadMediaFiles({
    coordinates,
    path: 'images',
    extensions: ['jpg'],
    onFailed,
    files: ['denied.jpg', 'bad.pdf', 'good.jpg'].map(
      (name) => new File(['image'], name),
    ),
  }).catch((error) => error)
  expect(failure).toBeInstanceOf(MediaUploadError)
  expect(failure.paths).toEqual(['images/good.jpg'])
  expect(
    onFailed.mock.calls.map(([file, index]) => [file.name, index]),
  ).toEqual([
    ['denied.jpg', 0],
    ['bad.pdf', 1],
  ])
  expect(notifications.error).toHaveBeenCalledExactlyOnceWith(
    '1 of 3 files uploaded',
    expect.objectContaining({
      description:
        'denied.jpg — Access denied\nbad.pdf uses a disallowed file extension',
    }),
  )
})

it('stops on a server-reported account change before client session data refreshes', async () => {
  mediaFunctions.initiateMediaUpload.mockRejectedValueOnce(
    new ApiAccountChangedError('Account changed'),
  )
  const onFailed = vi.fn()
  await expect(
    uploadMediaFiles({
      coordinates,
      path: 'images',
      onFailed,
      files: ['a.jpg', 'b.jpg'].map((name) => new File(['a'], name)),
    }),
  ).rejects.toThrow('Account changed')
  expect(onFailed).not.toHaveBeenCalled()
  expect(mediaFunctions.initiateMediaUpload).toHaveBeenCalledOnce()
})

it('renews expired and missing part URLs and retries a rejected URL once', async () => {
  const path = 'videos/clip.mp4'
  const file = new File(['video'], 'clip.mp4')
  const future = new Date(Date.now() + 900000).toISOString()
  mediaFunctions.initiateMediaUpload.mockResolvedValueOnce({
    kind: 'direct',
    path,
    plan: {
      kind: 'multipart',
      partCount: 2,
      partSize: 3,
      ticket: 'ticket',
      parts: [{ number: 1, url: 'expired' }],
      partUrlTtlSeconds: 0,
      expiresAt: future,
    },
  })
  mediaFunctions.renewMediaUpload
    .mockResolvedValueOnce({
      ttlSeconds: 900,
      parts: [
        { number: 1, url: 'first' },
        { number: 2, url: 'second' },
      ],
    })
    .mockResolvedValueOnce({
      ttlSeconds: 900,
      parts: [{ number: 1, url: 'retry' }],
    })
  const send = vi
    .spyOn(globalThis, 'fetch')
    .mockImplementation(async (url) =>
      String(url) === 'first'
        ? new Response(null, { status: 403 })
        : new Response(null, { headers: { etag: '"part"' } }),
    )
  mediaFunctions.confirmMediaUpload.mockResolvedValueOnce({ path })
  await expect(
    uploadMediaFiles({ coordinates, path: 'videos', files: [file] }),
  ).resolves.toEqual([path])
  expect(send.mock.calls.map((call) => call[0]).sort()).toEqual([
    'first',
    'retry',
    'second',
  ])
  expect(mediaFunctions.renewMediaUpload).toHaveBeenCalledTimes(2)
  expect(mediaFunctions.createMedia).not.toHaveBeenCalled()
})

describe('multipart part retries', () => {
  const path = 'images/photo.jpg'
  const run = () =>
    uploadMediaFiles({
      coordinates,
      files: [new File(['abcdef'], 'photo.jpg')],
      path: 'images',
    })
  function plan() {
    vi.useFakeTimers()
    mediaFunctions.initiateMediaUpload.mockResolvedValue({
      kind: 'direct',
      path,
      plan: {
        kind: 'multipart',
        ticket: 'retry',
        partSize: 3,
        parts: [1, 2].map((number) => ({
          number,
          url: 'https://bucket.test/' + number,
        })),
      },
    })
    mediaFunctions.confirmMediaUpload.mockResolvedValue({ path })
  }
  it.each([429, 503, 'network', 'RequestTimeout'] as const)(
    'retries only the failed part after %s',
    async (failure) => {
      plan()
      const calls: string[] = []
      vi.spyOn(globalThis, 'fetch').mockImplementation(async (url) => {
        const firstFailure =
          String(url).endsWith('/2') && !calls.includes(String(url))
        calls.push(String(url))
        if (firstFailure) {
          if (failure === 'network') throw new TypeError('Network error')
          if (failure === 'RequestTimeout')
            return new Response('<Error><Code>RequestTimeout</Code></Error>', {
              status: 400,
            })
          return new Response(null, { status: failure })
        }
        return new Response(null, { headers: { ETag: String(url).slice(-1) } })
      })
      const result = run()
      await vi.runAllTimersAsync()
      await expect(result).resolves.toEqual([path])
      expect(calls.filter((url) => url.endsWith('/1'))).toHaveLength(1)
      expect(calls.filter((url) => url.endsWith('/2'))).toHaveLength(2)
      expect(mediaFunctions.confirmMediaUpload).toHaveBeenCalledOnce()
      expect(mediaFunctions.abortMediaUpload).not.toHaveBeenCalled()
    },
  )
  it.each([
    [503, 3, 'ServiceUnavailable'],
    [400, 1, 'BadDigest'],
    [400, 3, 'RequestTimeout'],
  ] as const)(
    'stops after the expected attempts for HTTP %i (%i calls, %s)',
    async (status, count, code) => {
      plan()
      const put = vi
        .spyOn(globalThis, 'fetch')
        .mockImplementation(async (url) =>
          String(url).endsWith('/1')
            ? new Response('<Error><Code>' + code + '</Code></Error>', {
                status,
              })
            : new Response(null, { headers: { ETag: '2' } }),
        )
      const rejected = expect(run()).rejects.toThrow('status ' + status)
      await vi.runAllTimersAsync()
      await rejected
      expect(
        put.mock.calls.filter(([url]) => String(url).endsWith('/1')),
      ).toHaveLength(count)
      expect(mediaFunctions.abortMediaUpload).toHaveBeenCalledOnce()
      expect(mediaFunctions.confirmMediaUpload).not.toHaveBeenCalled()
    },
  )
})

it('settles every file without a success toast when cancelled during the first conflict', async () => {
  const onSkipped = vi.fn()
  await expect(
    uploadMediaFiles({
      coordinates,
      path: 'images',
      files: [new File(['photo'], 'photo.jpg'), new File(['next'], 'next.jpg')],
      directory: {
        entries: [{ name: 'photo.jpg', type: 'file', sha: 'v1' }],
        media: { capabilities: { replace: true } },
      },
      onSkipped,
      resolveConflict: async () => {
        notifications.loading.mock.calls[0][1].action?.props.onClick()
        return { action: 'keep' }
      },
    }),
  ).resolves.toEqual([])
  expect(onSkipped.mock.calls).toEqual([[1], [0]])
  expect(mediaFunctions.initiateMediaUpload).not.toHaveBeenCalled()
  expect(notifications.success).not.toHaveBeenCalled()
  expect(notifications.message).toHaveBeenCalledWith('0 of 2 files uploaded', {
    id: 'batch',
  })
})
