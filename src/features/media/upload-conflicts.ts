import { ApiAccountChangedError } from '#/client/api'
import { mediaUploadFilename } from '#/lib/media-upload-name'
import { MediaUploadConflict } from '#/shared/media-error'
import type { UploadRename } from '#/lib/media-upload-name'

type Action = 'keep' | 'replace' | 'recreate' | 'skip' | 'stop'
export type ConflictChoice = { action: Action; all?: boolean }
export type ConflictPrompt = {
  filename: string
  canReplace: boolean
  moreConflicts: boolean
  changed: boolean
  missing?: boolean
}
export type UploadDirectory = {
  entries: readonly { name: string; type: string; sha: string | null }[]
  media: { capabilities: { replace?: boolean }; rename?: UploadRename }
}
export type UploadTarget = {
  filename: string
  idempotencyKey: string
  rename?: UploadRename
  expectedVersion?: string
}

function numberedName(name: string, number: number) {
  const dot = name.lastIndexOf('.')
  return dot > 0
    ? `${name.slice(0, dot)}-${number}${name.slice(dot)}`
    : `${name}-${number}`
}

export async function uploadInOrder<
  T extends { path: string; version: string | null },
>(
  files: File[],
  options: {
    rename?: UploadRename
    directory?: UploadDirectory
    loadDirectory: () => Promise<UploadDirectory>
    resolveConflict?: (prompt: ConflictPrompt) => Promise<ConflictChoice>
    checkActive: () => void
    cancelled?: () => boolean
    skipped?: (index: number) => void
    failed: (file: File, index: number, cause: unknown) => void
    start: (file: File, index: number) => void
    write: (file: File, target: UploadTarget) => Promise<T>
    uploaded: (result: T, file: File, index: number) => void
  },
) {
  let directory = options.directory
  const occupied = new Map<string, string | null>()
  const addDirectory = (value: UploadDirectory) => {
    for (const entry of value.entries) {
      if (!occupied.has(entry.name))
        occupied.set(entry.name, entry.type === 'file' ? entry.sha : null)
    }
  }
  if (directory) addDirectory(directory)
  const targets = files.map((file) => ({
    filename: file.name,
    idempotencyKey: crypto.randomUUID(),
    rename: options.rename,
  }))
  const nameFor = (target: UploadTarget) =>
    mediaUploadFilename(
      target.filename.trim(),
      target.rename ?? directory?.media.rename,
      target.idempotencyKey,
    )
  let apply: Action | undefined
  async function uploadFile(file: File, index: number) {
    options.start(file, index)
    // The toast already settled queued files. Only skip this file if it
    // hasn't started writing. Once dispatched, report its actual result.
    function cancelledBeforeWrite() {
      if (!options.cancelled?.()) return false
      options.skipped?.(index)
      return true
    }
    let target: UploadTarget = targets[index]
    let base = await nameFor(target)
    let name = base
    let suffix = 0
    let changed = false
    let missing = false
    for (;;) {
      options.checkActive()
      if (cancelledBeforeWrite()) return 'stop' as const
      if (occupied.has(name)) {
        if (!directory && options.resolveConflict) {
          directory = await options.loadDirectory()
          if (cancelledBeforeWrite()) return 'stop' as const
          addDirectory(directory)
        }
        const version = occupied.get(name)
        const canReplace = Boolean(
          directory?.media.capabilities.replace && version,
        )
        let action =
          changed ||
          (apply === 'replace' && !canReplace) ||
          (apply === 'recreate' && !missing)
            ? undefined
            : apply
        if (!action && suffix === 0) {
          if (!options.resolveConflict)
            throw new MediaUploadConflict(name, version ?? null)
          const seen = new Set<string>()
          // Include conflicts between incoming files, even when their safe names coincide.
          let moreConflicts = false
          for (const next of targets.slice(index + 1)) {
            const candidate = await nameFor(next)
            if (occupied.has(candidate) || seen.has(candidate)) {
              moreConflicts = true
              break
            }
            seen.add(candidate)
          }
          options.checkActive()
          if (cancelledBeforeWrite()) return 'stop' as const
          const choice = await options.resolveConflict({
            filename: name,
            canReplace,
            moreConflicts,
            changed,
            ...(missing ? { missing: true } : {}),
          })
          options.checkActive()
          if (cancelledBeforeWrite()) return 'stop' as const
          action = choice.action
          if (choice.all && moreConflicts) apply = action
        }
        if (action === 'stop') return 'stop' as const
        if (action === 'skip') {
          options.skipped?.(index)
          break
        }
        if (suffix || action === 'keep') {
          do {
            name = numberedName(base, ++suffix)
          } while (occupied.has(name))
          target = {
            filename: name,
            rename: false,
            idempotencyKey: crypto.randomUUID(),
          }
        } else if (missing && (action === 'recreate' || action === 'replace')) {
          missing = false
          changed = false
          occupied.delete(name)
          target = {
            filename: name,
            rename: false,
            idempotencyKey: crypto.randomUUID(),
          }
        } else {
          if (!canReplace || !version)
            throw new Error('Replacing files is unavailable')
          target = {
            filename: name,
            expectedVersion: version,
            rename: false,
            idempotencyKey: crypto.randomUUID(),
          }
        }
      }
      if (cancelledBeforeWrite()) return 'stop' as const
      try {
        const result = await options.write(file, target)
        occupied.set(result.path.split('/').at(-1)!, result.version)
        options.uploaded(result, file, index)
        break
      } catch (error) {
        if (
          !(error instanceof MediaUploadConflict) ||
          !options.resolveConflict ||
          options.cancelled?.()
        )
          throw error
        name = error.path.split('/').at(-1)!
        if (!suffix) base = name
        missing = Boolean(target.expectedVersion && error.missing)
        changed = Boolean(target.expectedVersion && (missing || error.version))
        occupied.set(name, error.version)
      }
    }
  }

  for (const [index, file] of files.entries()) {
    options.checkActive()
    if (options.cancelled?.()) return
    try {
      if ((await uploadFile(file, index)) === 'stop') return
    } catch (error) {
      options.checkActive()
      if (error instanceof ApiAccountChangedError) throw error
      options.failed(file, index, error)
    }
  }
}
