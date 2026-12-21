import type { MediaVariant } from '#/lib/media-variants'
import { MediaNotFoundError, MediaUploadConflict } from '#/shared/media-error'
import {
  isFileAlreadyExistsError,
  isRepositoryProviderError,
} from '../repository/provider'
import { getFileExtension } from '#/lib/file-types'
import { decodeBase64Bytes } from '#/lib/media-assets'

import type {
  RepositoryApi,
  RepositoryDirectoryEntry,
} from '../repository/provider'
import type { Clock } from '../runtime/runtime-ports'

import { systemClock } from '../runtime/runtime-ports'

export { imagePresets } from '#/lib/media-variants'
export type { MediaVariant } from '#/lib/media-variants'

export type MediaAssetKind = 'directory' | 'file'

export interface MediaAsset {
  id: string
  kind: MediaAssetKind
  name: string
  path: string
  sha: string | null
  size: number | null
  contentType: string | null
}

export interface MediaManifest {
  provider: string
  directory: string
  assets: MediaAsset[]
  downloadUrls?: Array<{ path: string; url: string }>
}

export interface MediaOrigin {
  assetId: string
  path: string
  url: string
  expiresAt: string | null
  /** Content identity, or null when the provider cannot identify a version. */
  cacheKey: string | null
}

export interface MediaDeliveryLease {
  assetId: string
  path: string
  url: string
  expiresAt: string | null
  cacheKey: string | null
  variant?: MediaVariant
}

export interface MediaStoredFile {
  version: string
  bytes: Uint8Array
}

export interface MediaPreviewFile {
  etag: string | null
  body: ReadableStream<Uint8Array> | null
  notModified: boolean
  contentType?: string
}

export interface MediaMutationMetadata {
  message: string
  actor?: { name: string; email: string }
}

export interface MediaMutationResult {
  path: string
  version: string | null
  revision: string | null
  commitTimestamp?: string
}

export interface MediaStorageCapabilities {
  createDirectory: boolean
  replace?: boolean
  directUpload: boolean
  upload: boolean
  move: boolean
  /** Maximum file size for move and rename. Omit for unrestricted providers. */
  maxMoveBytes?: number
  rename: boolean
  remove: boolean
}

export interface MediaUploadPart {
  number: number
  url: string
}

export type MediaDirectUploadPlan =
  | Readonly<{
      kind: 'post'
      ticket: string
      url: string
      fields: Readonly<Record<string, string>>
      expiresAt: string
    }>
  | Readonly<{
      kind: 'multipart'
      ticket: string
      partSize: number
      /** Renewable providers can issue an initial subset of the parts. */
      partCount?: number
      partUrlTtlSeconds?: number
      parts: readonly MediaUploadPart[]
      expiresAt: string
    }>

export interface MediaDirectUpload {
  initiate: (input: {
    actorId?: string
    path: string
    size: number
    contentType: string
    metadata: MediaMutationMetadata
    reservationId: string
    expectedVersion?: string
  }) => Promise<MediaDirectUploadPlan>
  renew?: (input: {
    path: string
    ticket: string
    firstPart: number
    actorId?: string
    authorizeReplace?: () => Promise<void>
  }) => Promise<{ parts: readonly MediaUploadPart[]; ttlSeconds: number }>
  complete: (input: {
    actorId?: string
    /** Recheck the signed upload intent before publishing a replacement. */
    authorizeReplace?: () => Promise<void>
    /** Authorized canonical destination; verify against the signed ticket before side effects. */
    path: string
    ticket: string
    parts?: readonly { number: number; etag: string }[]
  }) => Promise<{
    result: MediaMutationResult
    reservationId: string
  }>
  abort: (input: {
    path: string
    ticket: string
    actorId?: string
  }) => Promise<{
    path: string
    reservationId: string
    /** The upload had already committed before the abort. */
    completed?: MediaMutationResult
  }>
}

export interface MediaStorage {
  id: string
  capabilities: MediaStorageCapabilities
  directUpload?: MediaDirectUpload
  list: (
    directory: string,
    options?: { forceRefresh?: boolean },
  ) => Promise<MediaManifest>
  resolveOrigins: (
    paths: string[],
    options?: { forceRefresh?: boolean },
  ) => Promise<MediaOrigin[]>
  /** Serve every preview variant directly from a trusted HTTPS origin, without reading the file on the server. */
  previewUrl?: (path: string) => Promise<string>
  read: (path: string) => Promise<MediaStoredFile>
  preview?: (path: string, ifNoneMatch?: string) => Promise<MediaPreviewFile>
  /** Create exclusively, or replace the expected version. Signal a confirmed missing target with MediaNotFoundError. */
  write: (input: {
    path: string
    content: string
    expectedVersion?: string
    metadata: MediaMutationMetadata
  }) => Promise<MediaMutationResult>
  createDirectory: (input: {
    path: string
    metadata: MediaMutationMetadata
  }) => Promise<MediaMutationResult>
  remove: (input: {
    path: string
    version: string
    metadata: MediaMutationMetadata
  }) => Promise<MediaMutationResult>
  move: (input: {
    path: string
    destination: string
    version: string
    metadata: MediaMutationMetadata
  }) => Promise<MediaMutationResult>
}

export interface MediaDelivery {
  /** Resolve initial GitHub directory URLs in the same batch as the listing. */
  fromDirectory?: boolean
  id: string
  resolve: (
    origins: MediaOrigin[],
    options?: { variant: MediaVariant },
  ) => Promise<MediaDeliveryLease[]>
  /** Mint delivery URLs from verified identities without resolving source URLs. */
  resolveAssets?: (input: {
    assets: MediaAsset[]
    variant: MediaVariant
  }) => Promise<MediaDeliveryLease[]>
  /** Called only inside the authenticated, path-authorized preview boundary. */
  preview?: (input: {
    asset: MediaAsset
    variant: MediaVariant
    read: () => Promise<MediaStoredFile>
  }) => Promise<MediaPreviewFile | null>
}

export { MediaNotFoundError }
export class MediaRevisionMismatchError extends Error {
  constructor() {
    super('The media file changed; refresh its delivery URL')
  }
}

export class MediaPreviewUnavailableError extends Error {
  constructor() {
    super('Image previews are busy; try again shortly')
  }
}

export interface MediaProviderSelection {
  repoId?: string
  /** Verified immutable provider account ID; changes on repository transfer. */
  ownerId?: string
  owner: string
  repo: string
  branch: string
  media: {
    name: string
    rootPath: string
    /** Validated media configuration, including properties contributed by plugins. */
    configuration?: Readonly<Record<string, unknown>>
    output: string | null
    extensions: string[]
  }
}

export interface MediaProviderResolver {
  resolveStorage: (
    context: MediaProviderSelection,
  ) =>
    MediaStorage | null | undefined | Promise<MediaStorage | null | undefined>
  resolveDelivery: (
    context: MediaProviderSelection,
    request?: { storageId: string; variant: MediaVariant },
  ) =>
    MediaDelivery | null | undefined | Promise<MediaDelivery | null | undefined>
}

function isStorageCapabilities(
  value: unknown,
): value is MediaStorageCapabilities {
  if (typeof value !== 'object' || value === null) return false
  const capabilities = value as Record<string, unknown>
  return (
    typeof capabilities.createDirectory === 'boolean' &&
    (capabilities.replace === undefined ||
      typeof capabilities.replace === 'boolean') &&
    typeof capabilities.directUpload === 'boolean' &&
    typeof capabilities.upload === 'boolean' &&
    (capabilities.maxMoveBytes === undefined ||
      (typeof capabilities.maxMoveBytes === 'number' &&
        Number.isSafeInteger(capabilities.maxMoveBytes) &&
        capabilities.maxMoveBytes > 0)) &&
    typeof capabilities.move === 'boolean' &&
    typeof capabilities.rename === 'boolean' &&
    typeof capabilities.remove === 'boolean'
  )
}

function isStorage(value: unknown): value is MediaStorage {
  if (typeof value !== 'object' || value === null) return false
  const storage = value as Partial<MediaStorage>
  const directUploadValue = (value as Record<string, unknown>).directUpload
  const directUpload =
    typeof directUploadValue === 'object' &&
    directUploadValue !== null &&
    typeof (directUploadValue as Record<string, unknown>).initiate ===
      'function' &&
    typeof (directUploadValue as Record<string, unknown>).complete ===
      'function' &&
    typeof (directUploadValue as Record<string, unknown>).abort === 'function'
  return (
    typeof storage.id === 'string' &&
    isStorageCapabilities(storage.capabilities) &&
    typeof storage.list === 'function' &&
    typeof storage.resolveOrigins === 'function' &&
    typeof storage.read === 'function' &&
    (storage.previewUrl === undefined ||
      typeof storage.previewUrl === 'function') &&
    (storage.preview === undefined || typeof storage.preview === 'function') &&
    typeof storage.write === 'function' &&
    typeof storage.createDirectory === 'function' &&
    typeof storage.remove === 'function' &&
    typeof storage.move === 'function' &&
    storage.capabilities.directUpload === directUpload
  )
}

function isDelivery(value: unknown): value is MediaDelivery {
  return (
    typeof value === 'object' &&
    value !== null &&
    typeof (value as MediaDelivery).id === 'string' &&
    typeof (value as MediaDelivery).resolve === 'function'
  )
}

export async function resolveMediaProvider({
  resolver,
  selection,
  fallbackStorage,
  fallbackDelivery,
  variant,
}: {
  resolver?: MediaProviderResolver
  selection: MediaProviderSelection
  fallbackStorage: MediaStorage
  fallbackDelivery: MediaDelivery
  variant?: MediaVariant
}) {
  const resolvedStorage = await resolver?.resolveStorage(selection)
  const storage = resolvedStorage ?? fallbackStorage
  if (!isStorage(storage)) throw new Error('Invalid media storage provider')
  const delivery =
    (variant && variant !== 'original'
      ? await resolver?.resolveDelivery(selection, {
          storageId: storage.id,
          variant,
        })
      : await resolver?.resolveDelivery(selection)) ?? fallbackDelivery
  if (!isDelivery(delivery)) throw new Error('Invalid media delivery provider')
  return { storage, delivery }
}

function contentType(path: string) {
  switch (getFileExtension(path).toLowerCase()) {
    case 'avif':
      return 'image/avif'
    case 'gif':
      return 'image/gif'
    case 'jpeg':
    case 'jpg':
      return 'image/jpeg'
    case 'png':
      return 'image/png'
    case 'svg':
      return 'image/svg+xml'
    case 'webp':
      return 'image/webp'
    default:
      return null
  }
}

export function mediaUrlExpiry(url: string, now: Date) {
  const parsed = new URL(url)
  const explicitExpiry = parsed.searchParams.get('se')
  if (explicitExpiry) {
    const timestamp = Date.parse(explicitExpiry)
    if (Number.isFinite(timestamp)) return new Date(timestamp).toISOString()
  }

  const unixExpiry = parsed.searchParams.get('Expires')
  if (unixExpiry && /^\d+$/.test(unixExpiry)) {
    return new Date(Number(unixExpiry) * 1000).toISOString()
  }

  const amazonDate = parsed.searchParams.get('X-Amz-Date')
  const amazonLifetime = parsed.searchParams.get('X-Amz-Expires')
  if (amazonDate && amazonLifetime && /^\d+$/.test(amazonLifetime)) {
    const match = /^(\d{4})(\d{2})(\d{2})T(\d{2})(\d{2})(\d{2})Z$/.exec(
      amazonDate,
    )
    if (match) {
      const [, year, month, day, hour, minute, second] = match
      const issuedAt = Date.UTC(
        Number(year),
        Number(month) - 1,
        Number(day),
        Number(hour),
        Number(minute),
        Number(second),
      )
      return new Date(issuedAt + Number(amazonLifetime) * 1000).toISOString()
    }
  }

  const temporaryParameters = new Set([
    'token',
    'sig',
    'signature',
    'x-amz-signature',
    'x-goog-signature',
  ])
  const signed = [...parsed.searchParams.keys()].some((key) =>
    temporaryParameters.has(key.toLowerCase()),
  )
  return signed ? new Date(now.getTime() + 5 * 60_000).toISOString() : null
}

export function createGitHubMediaStorage({
  api,
  owner,
  repo,
  branch,
  repositoryPrivate,
  list,
  resolveDirectory,
  onMutation,
  clock = systemClock,
}: {
  api: RepositoryApi
  onMutation?: (
    result: { commitSha: string; parentCommitSha?: string },
    changes: {
      path: string
      removed: boolean
      sourcePath?: string
      sha?: string
    }[],
    knownFiles?: RepositoryDirectoryEntry[],
  ) => Promise<void>
  owner: string
  repo: string
  branch: string
  repositoryPrivate?: boolean
  list: (
    directory: string,
    forceRefresh?: boolean,
  ) => Promise<
    Array<{
      type: 'dir' | 'file'
      name: string
      path: string
      sha: string | null
      size: number | null
      downloadUrl?: string | null
    }>
  >
  resolveDirectory?: (
    directory: string,
    forceRefresh?: boolean,
  ) => Promise<RepositoryDirectoryEntry[]>
  clock?: Clock
}): MediaStorage {
  return {
    id: 'github',
    capabilities: {
      createDirectory: true,
      directUpload: false,
      replace: true,
      upload: true,
      move: true,
      rename: true,
      remove: true,
    },
    async list(directory, options) {
      const entries = await list(directory, options?.forceRefresh)
      const downloadUrls = entries.flatMap((entry) =>
        entry.type === 'file' && entry.downloadUrl
          ? [{ path: entry.path, url: entry.downloadUrl }]
          : [],
      )
      return {
        provider: 'github',
        directory,
        ...(downloadUrls.length ? { downloadUrls } : {}),
        assets: entries.map((entry) => ({
          id: entry.path,
          kind: entry.type === 'dir' ? 'directory' : 'file',
          name: entry.name,
          path: entry.path,
          sha: entry.sha,
          size: entry.size,
          contentType: entry.type === 'file' ? contentType(entry.path) : null,
        })),
      }
    },
    async resolveOrigins(paths, options) {
      const requested = new Set(paths)
      const directories = new Set(
        paths.map((path) => path.split('/').slice(0, -1).join('/')),
      )
      const results = await Promise.all(
        [...directories].map((directory) =>
          resolveDirectory
            ? options?.forceRefresh
              ? resolveDirectory(directory, true)
              : resolveDirectory(directory)
            : api.getMediaDirectory(owner, repo, branch, directory),
        ),
      )
      const entries = results.flatMap((directory) =>
        directory
          .filter((entry) => entry.type === 'file' && requested.has(entry.path))
          .map((entry) => ({ ...entry })),
      )
      const missing = entries.filter(
        (entry) =>
          entry.type === 'file' &&
          requested.has(entry.path) &&
          !entry.downloadUrl,
      )
      if (missing.length) {
        const usePublicUrl =
          !options?.forceRefresh &&
          !(repositoryPrivate ?? (await api.getRepository(owner, repo)).private)
        const revision =
          usePublicUrl && missing.some((entry) => !entry.revision)
            ? await api.getRefSha(owner, repo, branch)
            : branch
        let cursor = 0
        // Only requested files need individual URL resolution. Never fan out the
        // entire overflow folder, and keep GitHub concurrency bounded.
        await Promise.all(
          Array.from({ length: Math.min(4, missing.length) }, async () => {
            while (cursor < missing.length) {
              const entry = missing[cursor++]
              if (usePublicUrl) {
                entry.downloadUrl = `https://raw.githubusercontent.com/${encodeURIComponent(owner)}/${encodeURIComponent(repo)}/${encodeURIComponent(entry.revision ?? revision)}/${entry.path.split('/').map(encodeURIComponent).join('/')}`
              } else if (api.getFileDownloadUrl) {
                const file = await api.getFileDownloadUrl(
                  owner,
                  repo,
                  entry.revision ?? branch,
                  entry.path,
                )
                if (file) Object.assign(entry, file)
              }
            }
          }),
        )
      }
      const now = clock.now()
      return entries.flatMap((entry): MediaOrigin[] => {
        if (
          entry.type !== 'file' ||
          !requested.has(entry.path) ||
          !entry.downloadUrl
        )
          return []
        try {
          const url = new URL(entry.downloadUrl)
          if (url.protocol !== 'https:' && url.protocol !== 'http:') return []
          return [
            {
              assetId: entry.path,
              path: entry.path,
              url: entry.downloadUrl,
              expiresAt: mediaUrlExpiry(entry.downloadUrl, now),
              cacheKey: entry.sha,
            },
          ]
        } catch {
          return []
        }
      })
    },
    async read(path) {
      const file = await api.getFile(owner, repo, path, branch)
      return {
        version: file.sha,
        bytes: decodeBase64Bytes(file.content),
      }
    },
    ...(api.getFileResponse
      ? {
          preview: async (path: string, ifNoneMatch?: string) => {
            const response = await api.getFileResponse!(
              owner,
              repo,
              path,
              branch,
              ifNoneMatch,
            )
            return {
              etag: response.headers.get('etag'),
              body: response.body,
              notModified: response.status === 304,
            }
          },
        }
      : {}),
    async write({ path, content, expectedVersion, metadata }) {
      const result = await api
        .putFile({
          owner,
          repo,
          branch,
          path,
          content,
          ...(expectedVersion ? { sha: expectedVersion } : {}),
          message: metadata.message,
          ...(metadata.actor ? { committer: metadata.actor } : {}),
        })
        .catch(async (error: unknown) => {
          if (
            !isFileAlreadyExistsError(error) &&
            !isRepositoryProviderError(error, 409) &&
            !(expectedVersion && isRepositoryProviderError(error, 404, 422))
          )
            throw error
          const matches = await api.getFiles(owner, repo, branch, [path], false)
          const current = matches.at(0)
          if (expectedVersion && !current) {
            // The blob lookup also omits directories. Confirm the path is free
            // before treating this failed conditional update as a missing file.
            const parent = path.split('/').slice(0, -1).join('/')
            const entry = (await list(parent, true)).find(
              (item) => item.path === path,
            )
            if (!entry) throw new MediaNotFoundError(path)
            if (entry.type === 'dir') throw new MediaUploadConflict(path, null)
            if (entry.sha !== expectedVersion)
              throw new MediaUploadConflict(path, entry.sha)
            throw error
          }
          if (
            (!current && !isFileAlreadyExistsError(error)) ||
            (expectedVersion && current?.sha === expectedVersion)
          )
            throw error
          throw new MediaUploadConflict(path, current?.sha ?? null)
        })
      const bytes = decodeBase64Bytes(content)
      let text: string | null = null
      try {
        const decoded = new TextDecoder('utf-8', { fatal: true }).decode(bytes)
        if (!decoded.includes('\0')) text = decoded
      } catch {
        /* Binary uploads have metadata only, even in a colocated collection. */
      }
      await onMutation?.(
        result,
        [{ path, removed: false }],
        [
          {
            path,
            name: path.slice(path.lastIndexOf('/') + 1),
            type: 'file',
            sha: result.sha,
            size: bytes.byteLength,
            content: text,
            downloadUrl: null,
          },
        ],
      )
      return {
        path: result.path,
        version: result.sha,
        revision: result.commitSha,
        ...(result.commitTimestamp
          ? { commitTimestamp: result.commitTimestamp }
          : {}),
      }
    },
    async createDirectory({ path, metadata }) {
      const marker = `${path}/.gitkeep`
      const result = await api.putFile({
        owner,
        repo,
        branch,
        path: marker,
        content: '',
        message: metadata.message,
        ...(metadata.actor ? { committer: metadata.actor } : {}),
      })
      await onMutation?.(
        result,
        [{ path: marker, removed: false }],
        [
          {
            path: marker,
            name: '.gitkeep',
            type: 'file',
            sha: result.sha,
            content: '',
            size: 0,
            downloadUrl: null,
          },
        ],
      )
      return {
        path,
        version: null,
        revision: result.commitSha,
        ...(result.commitTimestamp
          ? { commitTimestamp: result.commitTimestamp }
          : {}),
      }
    },
    async remove({ path, version, metadata }) {
      const result = await api.deleteFile({
        owner,
        repo,
        branch,
        path,
        sha: version,
        message: metadata.message,
        ...(metadata.actor ? { committer: metadata.actor } : {}),
      })
      await onMutation?.(result, [{ path, removed: true }])
      return {
        path,
        version: null,
        revision: result.commitSha,
        ...(result.commitTimestamp
          ? { commitTimestamp: result.commitTimestamp }
          : {}),
      }
    },
    async move({ path, destination, version, metadata }) {
      const result = await api.renameFile({
        owner,
        repo,
        branch,
        path,
        newPath: destination,
        sha: version,
        message: metadata.message,
        ...(metadata.actor ? { committer: metadata.actor } : {}),
      })
      await onMutation?.(result, [
        { path, removed: true },
        {
          path: destination,
          removed: false,
          sourcePath: path,
          sha: result.sha,
        },
      ])
      return {
        path: result.newPath,
        version: result.sha,
        revision: result.commitSha,
        ...(result.commitTimestamp
          ? { commitTimestamp: result.commitTimestamp }
          : {}),
      }
    },
  }
}

export function createDirectMediaDelivery(): MediaDelivery {
  return {
    id: 'direct',
    async resolve(origins) {
      return origins.map((origin) => ({ ...origin }))
    },
  }
}
