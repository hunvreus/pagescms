import { createElement } from 'react'
import { Button } from '#/components/ui/button'
import { browserTranslator, localizeErrorMessage } from '#/i18n/errors'
import { ApiAccountChangedError } from '#/client/api'
import { userFacingError } from '#/lib/access-denial'
import { toast, notifyError } from '#/lib/notifications'
import {
  readMedia,
  abortMediaUpload,
  confirmMediaUpload,
  renewMediaUpload,
  createMedia,
  initiateMediaUpload,
} from '#/client/api/media'

import { mediaQueryOptions } from '#/client/queries/content'
import type { QueryClient } from '@tanstack/react-query'
import { formatMediaMaxSize } from '#/lib/media-size'
import { MediaUploadConflict } from '#/shared/media-error'
import { uploadInOrder } from './upload-conflicts'
import type {
  ConflictChoice,
  ConflictPrompt,
  UploadDirectory,
} from './upload-conflicts'
import type { MediaCoordinates } from './media-browser'
import type { UploadRename } from '#/lib/media-upload-name'

export const MEDIA_UPLOAD_LIMIT = 20 * 1024 * 1024

export type MediaFieldTarget = { content: string; path: string[] }

export function validateMediaUpload(
  file: Pick<File, 'name' | 'size'>,
  extensions?: string[],
  maxsize?: number,
) {
  const extension = file.name.split('.').at(-1)?.toLowerCase() ?? ''
  const allowed = extensions?.map((value) => value.toLowerCase())
  if (allowed && !allowed.includes(extension))
    throw new Error(`${file.name} uses a disallowed file extension`)
  if (maxsize !== undefined && file.size > maxsize) {
    throw new Error(
      `${file.name} exceeds the ${formatMediaMaxSize(maxsize)} limit`,
    )
  }
}

export function mediaFileBase64(file: File, limit = MEDIA_UPLOAD_LIMIT) {
  if (file.size > limit)
    throw new Error(
      `${file.name} exceeds the ${formatMediaMaxSize(limit)} limit`,
    )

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

const PART_RETRY_DELAYS_MS = [250, 1000] as const

function waitForPartRetry(ms: number, signal: AbortSignal) {
  return new Promise<void>((resolve, reject) => {
    signal.throwIfAborted()
    const abort = () => {
      clearTimeout(timer)
      reject(signal.reason)
    }
    const timer = setTimeout(() => {
      signal.removeEventListener('abort', abort)
      resolve()
    }, ms)
    signal.addEventListener('abort', abort, { once: true })
  })
}

async function putUploadPart(
  blob: Blob,
  getUrl: () => Promise<string>,
  refresh: (() => void) | undefined,
  checkAccount: () => void,
  signal: AbortSignal,
) {
  let refreshed = false
  for (let retries = 0; ;) {
    signal.throwIfAborted()
    const url = await getUrl()
    checkAccount()
    let response: Response | undefined
    try {
      response = await fetch(url, {
        method: 'PUT',
        body: blob,
        redirect: 'error',
        signal,
      })
    } catch (error) {
      if (
        signal.aborted ||
        !(error instanceof TypeError) ||
        retries === PART_RETRY_DELAYS_MS.length
      )
        throw error
    }
    if (response) {
      if (response.status === 403 && refresh && !refreshed) {
        await response.body?.cancel()
        refreshed = true
        refresh()
        continue
      }
      // S3 also reports an idle upload socket as a 400 RequestTimeout.
      const retryable =
        response.status === 429 ||
        response.status >= 500 ||
        (response.status === 400 &&
          /<Code>\s*RequestTimeout\s*<\/Code>/.test(
            await response.text().catch(() => ''),
          ))
      if (!retryable || retries === PART_RETRY_DELAYS_MS.length) return response
      if (!response.bodyUsed) await response.body?.cancel()
    }
    await waitForPartRetry(PART_RETRY_DELAYS_MS[retries++], signal)
  }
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
      const { partUrlTtlSeconds } = plan
      // Use elapsed time so an incorrect browser clock cannot invalidate freshly signed URLs.
      const refreshAt = (ttl: number) =>
        performance.now() + 1000 * (ttl - Math.min(30, ttl / 4))
      const total = plan.partCount ?? plan.parts.length
      let next = 1
      const leases = new Map(
        plan.parts.map((part) => [
          part.number,
          {
            url: part.url,
            expiry:
              partUrlTtlSeconds === undefined
                ? Infinity
                : refreshAt(partUrlTtlSeconds),
          },
        ]),
      )
      let pending: Promise<void> | undefined
      async function partUrl(number: number) {
        for (;;) {
          checkAccount()
          const lease = leases.get(number)
          if (lease && lease.expiry > performance.now()) return lease.url
          if (!pending) {
            pending = renewMediaUpload({
              ...direct.coordinates,
              path: direct.path,
              ticket: plan.ticket,
              firstPart: number,
            })
              .then((batch) => {
                const expiry = refreshAt(batch.ttlSeconds)
                if (
                  !batch.parts.some((p) => p.number === number) ||
                  !Number.isFinite(expiry) ||
                  batch.ttlSeconds <= 0
                )
                  throw new Error('Invalid multipart upload URLs')
                for (const part of batch.parts)
                  leases.set(part.number, { url: part.url, expiry })
              })
              .finally(() => {
                pending = undefined
              })
          }
          await pending
        }
      }
      const controller = new AbortController()
      const workers = Array.from({ length: Math.min(3, total) }, async () => {
        while (next <= total && !controller.signal.aborted) {
          const number = next++
          const start = (number - 1) * plan.partSize
          const response = await putUploadPart(
            file.slice(start, start + plan.partSize),
            () => partUrl(number),
            partUrlTtlSeconds === undefined
              ? undefined
              : () => leases.delete(number),
            checkAccount,
            controller.signal,
          )
          await requireUploadResponse(response, `${file.name} part ${number}`)
          const etag = response.headers.get('etag')
          if (!etag)
            throw new Error(`Upload response omitted the ETag for ${file.name}`)
          completed.push({ number, etag })
          leases.delete(number)
        }
      })
      try {
        await Promise.all(workers)
      } catch (error) {
        controller.abort()
        await Promise.allSettled(workers)
        throw error
      }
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
  maxsize,
  field,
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
  maxsize?: number
  field?: MediaFieldTarget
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
  let notification: string | number | undefined = notificationId
  let cancelled = false
  const isCancelled = () => cancelled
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
      cancelled: isCancelled,
      loadDirectory: () => readMedia({ ...coordinates, path }),
      start(file, index) {
        const progress = `Uploading ${index + 1} of ${values.length} files…`
        notification = toast.loading(progress, {
          id: notification,
          action:
            index + 1 < values.length
              ? createElement(
                  Button,
                  {
                    type: 'button',
                    size: 'sm',
                    variant: 'outline',
                    className: 'ms-auto',
                    onClick() {
                      if (cancelled || !isActive()) return
                      cancelled = true
                      // Keep the current write visible until the provider acknowledges it.
                      toast.loading(progress, {
                        id: notification,
                        action: undefined,
                      })
                      for (let i = index + 1; i < values.length; i++)
                        onSkipped?.(i)
                    },
                  },
                  localizeErrorMessage(browserTranslator(), 'Cancel'),
                )
              : undefined,
        })
        validateMediaUpload(file, extensions, maxsize)
      },
      async write(file, target) {
        const request = {
          ...coordinates,
          path,
          ...target,
          ...(field ? { field } : {}),
        }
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
        const content = await mediaFileBase64(
          file,
          initiation.maximumBytes ?? MEDIA_UPLOAD_LIMIT,
        )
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
    if (!paths.length && isCancelled() && isActive())
      toast.message(`0 of ${values.length} files uploaded`, {
        id: notification,
      })
    else if (paths.length && isActive())
      toast.success(
        isCancelled()
          ? `${paths.length} of ${values.length} files uploaded`
          : `${paths.length} ${paths.length === 1 ? 'file uploaded' : 'files uploaded'}`,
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
