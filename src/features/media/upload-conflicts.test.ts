import { expect, it, vi } from 'vitest'
import { MediaUploadConflict } from '#/shared/media-error'
import { uploadInOrder } from './upload-conflicts'
import type {
  ConflictChoice,
  ConflictPrompt,
  UploadTarget,
} from './upload-conflicts'

function setup(names: string[], existing: string[], replace = true) {
  const files = names.map((name) => new File(['data'], name))
  const directory = {
    entries: existing.map((name) => ({ name, type: 'file', sha: 'original' })),
    media: { capabilities: { replace }, rename: 'safe' as const },
  }
  const options = {
    directory,
    loadDirectory: vi.fn(async () => directory),
    resolveConflict:
      vi.fn<(prompt: ConflictPrompt) => Promise<ConflictChoice>>(),
    start: vi.fn(),
    checkActive: vi.fn(),
    uploaded: vi.fn(),
    failed: vi.fn(),
    write: vi.fn(async (_file: File, target: UploadTarget) => ({
      path: target.filename,
      version: 'saved',
    })),
  }
  return { options, run: () => uploadInOrder(files, options) }
}

it('resolves one file at a time and keeps previous successes on Stop', async () => {
  const { options, run } = setup(
    ['first.png', 'a.png', 'b.png', 'c.png'],
    ['a.png', 'b.png'],
  )
  options.resolveConflict
    .mockResolvedValueOnce({ action: 'skip' })
    .mockResolvedValueOnce({ action: 'stop' })
  await run()
  expect(options.write.mock.calls.map(([file]) => file.name)).toEqual([
    'first.png',
  ])
  expect(options.write.mock.invocationCallOrder[0]).toBeLessThan(
    options.resolveConflict.mock.invocationCallOrder[0],
  )
  expect(
    options.resolveConflict.mock.calls.map(([prompt]) => prompt.moreConflicts),
  ).toEqual([true, false])
  expect(options.loadDirectory).not.toHaveBeenCalled()
})

it('applies Keep Both to remaining conflicts and retries raced suffixes create-only', async () => {
  const { options, run } = setup(
    ['Banner.PNG', 'logo.png'],
    ['banner.png', 'banner-1.png', 'logo.png'],
    false,
  )
  options.resolveConflict.mockResolvedValue({ action: 'keep', all: true })
  options.write.mockRejectedValueOnce(
    new MediaUploadConflict('images/banner-2.png', 'other'),
  )
  await run()
  expect(options.resolveConflict).toHaveBeenCalledOnce()
  expect(options.resolveConflict.mock.calls[0][0].canReplace).toBe(false)
  expect(
    options.write.mock.calls.map(([, t]) => [t.filename, t.expectedVersion]),
  ).toEqual([
    ['banner-2.png', undefined],
    ['banner-3.png', undefined],
    ['logo-1.png', undefined],
  ])
})

it('requires a fresh decision for a replacement that changed after Apply to All', async () => {
  const { options, run } = setup(['a.png', 'b.png'], ['a.png', 'b.png'])
  options.resolveConflict
    .mockResolvedValueOnce({ action: 'replace', all: true })
    .mockResolvedValueOnce({ action: 'skip' })
  options.write
    .mockResolvedValueOnce({ path: 'a.png', version: 'new' })
    .mockRejectedValueOnce(new MediaUploadConflict('b.png', 'updated'))
  await run()
  expect(options.resolveConflict.mock.calls[1][0]).toMatchObject({
    filename: 'b.png',
    changed: true,
    moreConflicts: false,
  })
  expect(options.write.mock.calls.map(([, t]) => t.expectedVersion)).toEqual([
    'original',
    'original',
  ])
  expect(options.uploaded).toHaveBeenCalledTimes(1)
})

it('prompts before recreating when a replacement target was deleted', async () => {
  const { options, run } = setup(['a.png'], ['a.png'])
  options.resolveConflict
    .mockResolvedValueOnce({ action: 'replace' })
    .mockResolvedValueOnce({ action: 'recreate' })
  options.write
    .mockRejectedValueOnce(new MediaUploadConflict('a.png', null, true))
    .mockResolvedValueOnce({ path: 'a.png', version: 'recreated' })
  await run()
  expect(options.resolveConflict).toHaveBeenCalledTimes(2)
  expect(options.resolveConflict.mock.calls[1][0]).toMatchObject({
    filename: 'a.png',
    canReplace: false,
    changed: true,
    missing: true,
  })
  expect(options.write).toHaveBeenCalledTimes(2)
  expect(options.write.mock.calls[0][1].expectedVersion).toBe('original')
  expect(options.write.mock.calls[1][1]).not.toHaveProperty('expectedVersion')
  expect(options.uploaded).toHaveBeenCalledTimes(1)
})

it('offers no recreate or replace action when the file became a folder', async () => {
  const { options, run } = setup(['a.png'], ['a.png'])
  options.resolveConflict
    .mockResolvedValueOnce({ action: 'replace' })
    .mockResolvedValueOnce({ action: 'keep' })
  options.write.mockRejectedValueOnce(new MediaUploadConflict('a.png', null))
  await run()
  const prompt = options.resolveConflict.mock.calls[1][0]
  expect(prompt.canReplace).toBe(false)
  expect(prompt.missing).toBeFalsy()
  expect(options.write.mock.calls[1][1].filename).toBe('a-1.png')
})
