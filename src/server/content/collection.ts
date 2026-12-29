import { SitePage, sitePath } from '#/shared/site'
import { collectionPresentation } from '#/shared/collection-presentation'
import { isRecord, toJsonValue } from '#/shared/json'
import { configurationStoreFor } from '#/server/cache/configuration-access'
import {
  visibleCollectionEntries,
  checkCollectionChildren,
} from './collection-children'
import { projectLocale } from '#/lib/i18n-values'
import { localizedDirectory } from './localized-directory'
import {
  getContentPrimaryField,
  hasDatedFilename,
} from '#/lib/content-filename'
import { allowsCustomCommitMessage } from '#/lib/commit-message'
import {
  collectionDirectoryPath,
  configuredMediaSchemas,
  findContentSchema,
} from '#/shared/configuration-content'
import { contentFormats, parseContent } from '#/shared/content-serialization'
import { transformContentFields } from '#/lib/content-field-values'
import {
  createCollectionProjector,
  collectionViewModel,
} from '#/features/collections/collection-model'

import { admittedConfigurationScope } from '#/server/cache/configuration'

import type {
  ContentFormat,
  FrontmatterDelimiters,
} from '#/shared/content-serialization'
import type { JsonValue } from '#/shared/json'
import type { Database } from '#/server/db/client'
import type { RepositoryUser } from '../repository/repositories'
import type { RepositoryAccessService } from '#/server/access/repository'

type CollectionEntry = { hasChildren?: boolean } & (
  | {
      type: 'dir'
      name: string
      path: string
      parentPath: string
    }
  | {
      type: 'file'
      sha: string | null
      name: string
      path: string
      parentPath: string
      isNode: boolean
      locale?: string
      sitePath?: string
      fields: JsonValue
    }
)
function contentFormat(value: unknown): ContentFormat | undefined {
  return typeof value === 'string' && contentFormats.has(value as ContentFormat)
    ? (value as ContentFormat)
    : undefined
}

function delimiters(value: unknown): FrontmatterDelimiters | undefined {
  if (typeof value === 'string') return value
  if (
    Array.isArray(value) &&
    value.every((item): item is string => typeof item === 'string')
  ) {
    return value
  }
}

function dateFromFilename(value: string) {
  const match = /^(\d{4})-(\d{2})-(\d{2})/.exec(value)
  return match ? `${match[1]}-${match[2]}-${match[3]}` : undefined
}

export async function loadCollection({
  database,
  repositoryAccess,
  user,
  owner,
  repo,
  branch,
  repoId,
  name,
  path,
  locale,
  forceRefresh,
  siteLookup,
}: {
  database: Database
  repositoryAccess: RepositoryAccessService
  user: RepositoryUser
  owner: string
  repo: string
  branch: string
  repoId?: string
  name: string
  path?: string
  locale?: string
  siteLookup?: boolean
  forceRefresh?: boolean
}) {
  const {
    api,
    repository,
    identity: admittedIdentity,
  } = await repositoryAccess.resolve(user, owner, repo, branch, repoId)
  const configuration = await configurationStoreFor(
    repositoryAccess,
    database,
  ).get(
    api,
    owner,
    repo,
    branch,
    repository ? String(repository.id) : undefined,
    repository && admittedConfigurationScope(admittedIdentity),
  )
  if (!configuration) throw new Error('Repository configuration not found')
  const schema = findContentSchema(configuration.object, name)
  if (!schema || schema.type !== 'collection') {
    throw new Error(`Collection ${name} was not found`)
  }
  const view = isRecord(schema.view) ? schema.view : {}
  const node = isRecord(view.node) ? view.node : undefined
  const nodeFilename =
    typeof node?.filename === 'string' && node.filename
      ? node.filename
      : undefined
  const directory = collectionDirectoryPath(schema, path)
  const presentation = collectionPresentation(configuration.object, schema)
  const localization = presentation.i18n ?? undefined
  const selectedLocale = locale ?? localization?.default
  const pattern = siteLookup ? SitePage.parse(schema.site).path : undefined
  const directoryResult = await localizedDirectory(
    database,
    {
      api,
      owner,
      repo,
      branch,
      path: directory,
      repositoryId: configuration.repositoryId,
      context: 'collection',
      enabled: true,
      forceRefresh,
      nodeFilename: pattern ? undefined : nodeFilename,
      lookup: pattern
        ? pattern.includes('{fields.')
          ? 'fields'
          : 'names'
        : undefined,
    },
    schema,
    selectedLocale,
  )
  const entries = visibleCollectionEntries(
    directoryResult.entries,
    schema,
    directory,
    nodeFilename,
    node?.hideDirs,
  )
  const format = contentFormat(schema.format)
  const fieldDefinitions = Array.isArray(schema.fields) ? schema.fields : []
  const contentDelimiters = delimiters(schema.delimiters)
  const model = collectionViewModel({
    fields: schema.fields,
    filename: schema.filename,
    view: schema.view,
  })
  const projectFields = createCollectionProjector(model)
  const errors: string[] = []
  const parseErrorPaths: string[] = []
  const contents: CollectionEntry[] = []

  for (const entry of entries) {
    if (entry.type === 'dir') {
      contents.push({
        type: 'dir',
        name: entry.name,
        path: entry.path,
        parentPath: entry.parentPath,
      })
      continue
    }
    let page =
      pattern && sitePath(pattern, entry.path, undefined, selectedLocale)
    let fields: JsonValue = { name: entry.name }
    if (format && fieldDefinitions.length && entry.content !== null) {
      try {
        const content = parseContent(entry.content, {
          format,
          delimiters: contentDelimiters,
        })
        const document = format.startsWith('yaml')
          ? toJsonValue(content)
          : (content as JsonValue)
        const parsed =
          localization?.scheme === 'fields'
            ? projectLocale(schema, document, selectedLocale!)
            : document
        if (
          isRecord(parsed) &&
          !('date' in parsed) &&
          hasDatedFilename(schema.filename)
        ) {
          const date = dateFromFilename(entry.name)
          if (date) parsed.date = date
        }
        const transformed = isRecord(parsed)
          ? transformContentFields(fieldDefinitions, parsed, 'read', {
              initializeMissing: false,
              customOnly: true,
              configuration: configuration.object,
            })
          : parsed
        if (pattern)
          page = sitePath(pattern, entry.path, transformed, selectedLocale)
        fields = projectFields(transformed) as JsonValue
      } catch (error) {
        parseErrorPaths.push(entry.path)
        errors.push(
          `Could not parse ${entry.path}: ${error instanceof Error ? error.message : 'unknown error'}`,
        )
      }
    }
    contents.push({
      type: 'file',
      ...(page ? { sitePath: page } : {}),
      sha: entry.sha,
      name: entry.name,
      path: entry.path,
      parentPath: entry.parentPath,
      isNode: entry.isNode,
      ...(localization?.scheme === 'files' ? { locale: selectedLocale } : {}),
      fields,
    })
  }

  if (
    !siteLookup &&
    view.layout === 'tree' &&
    view.checkChildren === true &&
    directoryResult.revision
  ) {
    const paths = new Set<string>()
    for (const item of contents) {
      if (item.type === 'dir') paths.add(item.path)
      else if (item.isNode) paths.add(item.parentPath)
    }
    const checked = await checkCollectionChildren(
      api,
      owner,
      repo,
      directoryResult.revision,
      schema,
      [...paths],
      nodeFilename,
      node?.hideDirs,
      selectedLocale,
    )
    for (const item of contents) {
      if (item.type === 'file' && !item.isNode) continue
      const found = checked.get(
        item.type === 'dir' ? item.path : item.parentPath,
      )
      if (found !== undefined) item.hasChildren = found
    }
  }

  return {
    collection: {
      ...presentation,
      locale: selectedLocale ?? null,
      localized: schema.localized === true,
      allowCustomMessage: allowsCustomCommitMessage(
        configuration.object,
        schema,
      ),
      primaryField: getContentPrimaryField(schema),
      path: directory,
      extension: typeof schema.extension === 'string' ? schema.extension : null,
      filename: typeof schema.filename === 'string' ? schema.filename : null,
      fields: fieldDefinitions as JsonValue,
      list: schema.list ? (schema.list as JsonValue) : null,
      filenameField:
        schema.filenameField === true || schema.filenameField === 'create',
      view: (typeof schema.view === 'object' && schema.view !== null
        ? schema.view
        : {}) as JsonValue,
    },
    contents,
    errors,
    parseErrorPaths,
    media: configuredMediaSchemas(configuration.object),
  }
}
