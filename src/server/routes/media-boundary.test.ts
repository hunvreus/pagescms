import { afterEach, expect, it, vi } from 'vitest'
import { api } from '#/server/routes/index'
import type { RequestServices } from '#/server/context'
import type * as media from '#/server/services/media'

const calls = vi.hoisted(() => ({
  uploadMediaFile: vi.fn(),
  deleteMediaFile: vi.fn(),
  initiateMediaUpload: vi.fn(),
  confirmMediaUpload: vi.fn(),
  abortMediaUpload: vi.fn(),
  renewMediaUpload: vi.fn(),
  createMediaFolder: vi.fn(),
  renameMedia: vi.fn(),
  moveMedia: vi.fn(),
}))
vi.mock('#/server/services/media', async (importOriginal) => ({
  ...(await importOriginal<typeof media>()),
  ...calls,
}))
afterEach(() => vi.resetAllMocks())

const coordinates = {
  owner: 'owner',
  repo: 'site',
  branch: 'main',
  name: 'images',
}
const services = {
  getSession: async () => ({
    user: {
      id: 'user',
      name: 'User',
      email: 'u@example.test',
      emailVerified: true,
    },
  }),
} as unknown as RequestServices
const request = (
  path: string,
  input: unknown,
  origin = 'https://cms.test',
  customServices = services,
) =>
  api.request(
    `https://cms.test/api/media/${({ upload: 'files', 'upload/initiate': 'uploads', 'upload/confirm': 'uploads', 'upload/abort': 'uploads', 'upload/parts': 'uploads/parts', folder: 'folders', delete: 'files', rename: 'files/name', move: 'files/path' } as Record<string, string>)[path]}`,
    {
      method:
        path === 'delete' || path === 'upload/abort'
          ? 'DELETE'
          : ['rename', 'move', 'upload/confirm'].includes(path)
            ? 'PATCH'
            : 'POST',
      headers: {
        origin,
        'content-type': 'application/json',
        'x-pagescms-account': 'user',
      },
      body: JSON.stringify(input),
    },
    { publicBaseUrl: 'https://cms.test', getServices: () => customServices },
  )

it('routes media writes to the existing operations with validated input', async () => {
  const cases = [
    [
      'upload',
      calls.uploadMediaFile,
      { filename: 'a.png', content: 'YQ==', idempotencyKey: 'id' },
    ],
    [
      'upload/initiate',
      calls.initiateMediaUpload,
      {
        filename: 'a.png',
        size: 1,
        contentType: 'image/png',
        idempotencyKey: 'id',
      },
    ],
    [
      'upload/confirm',
      calls.confirmMediaUpload,
      { path: 'images/a.png', ticket: 'ticket' },
    ],
    [
      'upload/abort',
      calls.abortMediaUpload,
      { path: 'images/a.png', ticket: 'ticket' },
    ],
    [
      'upload/parts',
      calls.renewMediaUpload,
      { path: 'images/a.png', ticket: 'ticket', firstPart: 3 },
    ],
    ['folder', calls.createMediaFolder, { path: 'images', folder: 'new' }],
    ['delete', calls.deleteMediaFile, { path: 'images/a.png', sha: 'sha' }],
    [
      'rename',
      calls.renameMedia,
      { path: 'images/a.png', sha: 'sha', filename: 'b.png' },
    ],
    [
      'move',
      calls.moveMedia,
      { path: 'images/a.png', sha: 'sha', destination: 'images/new' },
    ],
  ] as const
  for (const [path, operation, data] of cases) {
    operation.mockResolvedValueOnce({ ok: true })
    const response = await request(path, { ...coordinates, ...data })
    expect(response.status).toBe(200)
    expect(operation).toHaveBeenCalledOnce()
    expect(operation).toHaveBeenCalledWith(
      services,
      expect.objectContaining({ id: 'user' }),
      expect.objectContaining(coordinates),
    )
  }
})

it('rejects cross-origin and invalid uploads before invoking an operation', async () => {
  const upload = {
    ...coordinates,
    filename: 'a.png',
    content: 'YQ==',
    idempotencyKey: 'id',
  }
  expect((await request('upload', upload, 'https://other.test')).status).toBe(
    403,
  )
  expect(
    (await request('upload', { ...upload, idempotencyKey: '' })).status,
  ).toBe(400)
  expect(calls.uploadMediaFile).not.toHaveBeenCalled()
})

it('derives the POST /api/media/files HTTP body limit from configured mediaMaxBytes', async () => {
  const MiB = 1024 * 1024
  // 25 MiB decoded payload -> ~33.33 MiB base64 (> old hardcoded 28 MiB limit).
  const twentyFiveMiBBase64 = 'A'.repeat(Math.ceil((25 * MiB) / 3) * 4)
  const payload = {
    ...coordinates,
    filename: 'large.bin',
    content: twentyFiveMiBBase64,
    idempotencyKey: 'large-http-upload',
  }

  const defaultResponse = await request('upload', payload)
  expect(defaultResponse.status).toBe(413)
  expect(calls.uploadMediaFile).not.toHaveBeenCalled()

  const configuredServices = {
    ...services,
    configuration: { mediaMaxBytes: 32 * MiB },
  } as unknown as RequestServices
  calls.uploadMediaFile.mockResolvedValueOnce({
    path: 'images/large.bin',
    revision: 'sha-large',
  })
  const raisedResponse = await request(
    'upload',
    payload,
    'https://cms.test',
    configuredServices,
  )
  expect(raisedResponse.status).toBe(200)
  expect(calls.uploadMediaFile).toHaveBeenCalledOnce()

  const overRaisedLimit = await request(
    'upload',
    {
      ...payload,
      // Exceeds ceil(32 MiB / 3) * 4 + 1 MiB.
      content: 'A'.repeat(Math.ceil((34 * MiB) / 3) * 4),
    },
    'https://cms.test',
    configuredServices,
  )
  expect(overRaisedLimit.status).toBe(413)
})

it('rejects invalid or cross-origin part renewals before signing', async () => {
  const input = {
    ...coordinates,
    path: 'images/a.png',
    ticket: 'ticket',
    firstPart: 1,
  }
  expect(
    (await request('upload/parts', input, 'https://other.test')).status,
  ).toBe(403)
  expect(
    (await request('upload/parts', { ...input, firstPart: 10_001 })).status,
  ).toBe(400)
  expect(calls.renewMediaUpload).not.toHaveBeenCalled()
})
