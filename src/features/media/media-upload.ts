import { browserTranslator } from '#/i18n/errors'
import { ApiAccountChangedError } from '#/client/api'
import { userFacingError } from '#/lib/access-denial'
import { toast, notifyError } from '#/lib/notifications'
import {
  readMedia,
  abortMediaUpload,
  confirmMediaUpload,
  createMedia,
  initiateMediaUpload,
} from '#/client/api/media'

import { mediaQueryOptions } from '#/client/queries/content'
import type { QueryClient } from '@tanstack/react-query'
import { MediaUploadConflict } from '#/shared/media-error'
import { uploadInOrder } from './upload-conflicts'
import type {
  ConflictChoice,
  ConflictPrompt,
  UploadDirectory,
} from './upload-conflicts'
import type { MediaCoordinates } from './media-browser'
import type { UploadRename } from '#/lib/media-upload-name'

/** Largest file the API accepts inline; matches the server-side check in `createMedia`. */
export const MEDIA_UPLOAD_LIMIT = 20 * 1024 * 1024

/** Checks every upload, whatever storage receives it. */
export function validateMediaUpload(
  file: Pick<File, 'name' | 'size'>,
  extensions?: string[],
) {
  const extension = file.name.split('.').at(-1)?.toLowerCase() ?? ''
  const allowed = extensions?.map((value) => value.toLowerCase())
  if (allowed && !allowed.includes(extension))
    throw new Error(`${file.name} uses a disallowed file extension`)
}

/**
 * Uploads sent through the API are base64-encoded in one request, so they are
 * limited to MEDIA_UPLOAD_LIMIT. Direct uploads go straight to storage, which
 * enforces its own limit when it plans the upload.
 */
export function validateServerMediaUpload(file: Pick<File, 'name' | 'size'>) {
  if (file.size > MEDIA_UPLOAD_LIMIT)
    throw new Error(`${file.name} exceeds the 20 MB limit`)
}

export function mediaFileBase64(file: File) {
  return new Promise<string>((resolve, reject) => {
    const reader = new FileReader()
    reader.onerror = () => reject(new Error(`Could not read ${file.name}`))
    reader.onload = () => {
      const result = String(reader.result)
      resolve(result.slice(result.indexOf(',') + 1))
    }
    reader.readAsDataURL(file)
  })
}

async function requireUploadResponse(response: Response, label: string) {
  if (!response.ok)
    throw new Error(`${label} failed with status ${response.status}`)
  return response
}

const CONFIRMATION_RETRY_DELAYS_MS = [0, 500, 1_500] as const

async function confirmDirectUpload(
  data: MediaCoordinates & {
    path: string
    ticket: string
    parts?: { number: number; etag: string }[]
  },
  checkAccount: () => void,
) {
  let lastError: unknown
  for (const delay of CONFIRMATION_RETRY_DELAYS_MS) {
    if (delay > 0) {
      await new Promise<void>((resolve) => setTimeout(resolve, delay))
    }
    checkAccount()
    try {
      return await confirmMediaUpload(data)
    } catch (error) {
      if (
        error instanceof MediaUploadConflict ||
        error instanceof ApiAccountChangedError
      )
        throw error
      lastError = error
    }
  }
  throw lastError
}

async function uploadDirectFile(
  file: File,
  direct: Extract<
    Awaited<ReturnType<typeof initiateMediaUpload>>,
    { kind: 'direct' }
  > & { coordinates: MediaCoordinates },
  checkAccount: () => void,
) {
  const { plan } = direct
  let confirming = false
  let completedParts: Array<{ number: number; etag: string }> | undefined
  try {
    checkAccount()
    if (plan.kind === 'post') {
      const form = new FormData()
      for (const [name, value] of Object.entries(plan.fields)) {
        form.append(name, value)
      }
      form.append('file', file, file.name)
      await requireUploadResponse(
        await fetch(plan.url, {
          method: 'POST',
          body: form,
          redirect: 'error',
        }),
        file.name,
      )
    } else {
      const completed: Array<{ number: number; etag: string }> = []
      let next = 0
      const workers = Array.from(
        { length: Math.min(3, plan.parts.length) },
        async () => {
          while (next < plan.parts.length) {
            checkAccount()
            const part = plan.parts[next++]
            const start = (part.number - 1) * plan.partSize
            const response = await requireUploadResponse(
              await fetch(part.url, {
                redirect: 'error',
                method: 'PUT',
                body: file.slice(start, start + plan.partSize),
              }),
              `${file.name} part ${part.number}`,
            )
            const etag = response.headers.get('etag')
            if (!etag)
              throw new Error(
                `Upload response omitted the ETag for ${file.name}`,
              )
            completed.push({ number: part.number, etag })
          }
        },
      )
      await Promise.all(workers)
      completedParts = completed
    }
    confirming = true
    return await confirmDirectUpload(
      {
        ...direct.coordinates,
        path: direct.path,
        ticket: plan.ticket,
        ...(completedParts ? { parts: completedParts } : {}),
      },
      checkAccount,
    )
  } catch (error) {
    // A lost confirmation response can mean that storage already committed the file.
    if (confirming && !(error instanceof MediaUploadConflict)) throw error
    try {
      checkAccount()
      await abortMediaUpload({
        ...direct.coordinates,
        path: direct.path,
        ticket: plan.ticket,
      })
    } catch {
      // The provider lifecycle/reconciliation policy cleans abandoned uploads.
    }
    throw error
  }
}

export class MediaUploadError extends Error {
  constructor(
    message: string,
    readonly paths: string[],
    options?: ErrorOptions,
  ) {
    super(message, options)
    this.name = 'MediaUploadError'
  }
}

export async function uploadMediaFiles({
  coordinates,
  notificationId,
  extensions,
  files,
  limit,
  path,
  rename,
  directory,
  queryClient,
  onSkipped,
  onFailed,
  resolveConflict,
  onUploaded,
  isActive = () => true,
}: {
  coordinates: MediaCoordinates
  notificationId?: string
  extensions?: string[]
  files: FileList | File[]
  limit?: number
  path: string
  rename?: UploadRename
  queryClient?: QueryClient
  onSkipped?: (index: number) => void
  onFailed?: (file: File, index: number, reason: string) => void
  directory?: UploadDirectory
  resolveConflict?: (prompt: ConflictPrompt) => Promise<ConflictChoice>
  isActive?: () => boolean
  onUploaded?: (
    result: Awaited<ReturnType<typeof createMedia>>,
    file: File,
    index: number,
  ) => void
}) {
  const values = Array.from(files).slice(0, limit)
  const paths: string[] = []
  const failures: { description: string; cause: unknown }[] = []

  if (!values.length) return paths
  const notification = isActive()
    ? toast.loading(
        `Uploading 1 of ${values.length} files…`,
        ...(notificationId ? [{ id: notificationId }] : []),
      )
    : undefined
  const checkAccount = () => {
    if (!isActive())
      throw new Error('Upload stopped because the signed-in account changed.')
  }
  const dismiss = () => {
    if (notification !== undefined) toast.dismiss(notification)
  }
  try {
    const cached =
      queryClient?.getQueryData(
        mediaQueryOptions({ ...coordinates, path }).queryKey,
      ) ?? queryClient?.getQueryData(mediaQueryOptions(coordinates).queryKey)
    await uploadInOrder(values, {
      directory:
        directory ?? (cached?.media.path === path ? cached : undefined),
      skipped: onSkipped,
      failed(file, index, cause) {
        const reason = userFacingError(
          cause,
          'Could not upload media.',
          browserTranslator(),
        )
        failures.push({
          description: reason.includes(file.name)
            ? reason
            : `${file.name} — ${reason}`,
          cause,
        })
        try {
          onFailed?.(file, index, reason)
        } catch (error) {
          console.warn(
            'Could not update the failed upload in the local view',
            error,
          )
        }
      },
      rename,
      resolveConflict,
      checkActive: checkAccount,
      loadDirectory: () => readMedia({ ...coordinates, path }),
      start(file, index) {
        toast.loading(`Uploading ${index + 1} of ${values.length} files…`, {
          id: notification,
        })
        validateMediaUpload(file, extensions)
      },
      async write(file, target) {
        const request = { ...coordinates, path, ...target }
        const initiation = await initiateMediaUpload({
          ...request,
          size: file.size,
          contentType: file.type || 'application/octet-stream',
        })
        checkAccount()
        if (initiation.kind === 'direct')
          return uploadDirectFile(
            file,
            { ...initiation, coordinates },
            checkAccount,
          )
        validateServerMediaUpload(file)
        const content = await mediaFileBase64(file)
        checkAccount()
        return createMedia({ ...request, content })
      },
      uploaded(result, file, index) {
        paths.push(result.path)
        try {
          if (isActive()) onUploaded?.(result, file, index)
        } catch (error) {
          console.warn('Upload confirmed but local update failed', error)
        }
      },
    })

    if (failures.length)
      throw new MediaUploadError(
        failures.map((failure) => failure.description).join('\n'),
        paths,
        { cause: failures.length === 1 ? failures[0].cause : undefined },
      )
    if (paths.length && isActive())
      toast.success(
        `${paths.length} ${paths.length === 1 ? 'file uploaded' : 'files uploaded'}`,
        { id: notification },
      )
    else dismiss()
    return paths
  } catch (cause) {
    const detail =
      cause instanceof MediaUploadError
        ? cause.message
        : userFacingError(cause, 'Could not upload media.')
    if (isActive())
      notifyError(
        cause instanceof MediaUploadError ? (cause.cause ?? cause) : cause,
        'Could not upload media.',
        {
          title: `${paths.length} of ${values.length} files uploaded`,
          id: notification,
          description: detail,
          classNames: {
            description: 'max-h-48 overflow-auto whitespace-pre-line',
          },
        },
      )
    else dismiss()
    throw cause instanceof MediaUploadError
      ? cause
      : new MediaUploadError(detail, paths)
  }
}
