import { isRecord, toJsonValue } from '#/shared/json'
import { cachePolicy } from '#/server/cache/policy'
import { readReferenceFileCached } from '#/server/cache/repository-read'
import { configurationStoreFor } from '#/server/cache/configuration-access'
import { base64ByteLength, decodeBase64Utf8 } from '#/lib/base64'
import { UserError } from '#/server/http'
import { contentI18n, canonicalEntryPath, localizedPath } from '#/lib/i18n'
import { projectLocale } from '#/lib/i18n-values'
import { localizedDirectory } from './localized-directory'
import {
  collectionDirectoryPath,
  configuredMediaSchemas,
  findContentSchema,
} from '#/shared/configuration-content'
import { transformMediaFieldValues } from '#/lib/media-field-values'
import { contentFormats, parseContent } from '#/shared/content-serialization'
import {
  getContentPrimaryField,
  hasDatedFilename,
} from '#/lib/content-filename'
import { transformContentFields } from '#/lib/content-field-values'
import { normalizeGitPath } from '#/shared/git-path'
import { admittedConfigurationScope } from '#/server/cache/configuration'
import type {
  ContentFormat,
  FrontmatterDelimiters,
} from '#/shared/content-serialization'
import type { JsonObject, JsonValue } from '#/shared/json'
import type { Database } from '#/server/db/client'
import type { RepositoryUser } from '../repository/repositories'
import type { RepositoryAccessService } from '#/server/access/repository'

const MAX_DIRECTORIES = 50
const MAX_OPTIONS = 100
function access(value: unknown, path: string): unknown {
  let cursor = value
  for (const segment of path
    .replace(/\[(\d+)\]/g, '.$1')
    .split('.')
    .filter(Boolean)) {
    if (
      segment === '__proto__' ||
      segment === 'constructor' ||
      segment === 'prototype'
    )
      return
    if (
      !cursor ||
      typeof cursor !== 'object' ||
      !Object.hasOwn(cursor, segment)
    )
      return
    cursor = (cursor as Record<string, unknown>)[segment]
  }
  return cursor
}
interface ListOptionPart {
  row: number
  kind: 'value' | 'label'
}
const templateToken = /\\([{}])|\{([^}]+)\}/g
function isRowField(token: string | undefined) {
  return token && token !== 'path' && token !== 'locale'
}
function entryBasename(path: string, root: string, node: string | undefined) {
  const parts = path.split('/')
  const filename = parts.pop()!
  if (filename === node && parts.length && parts.join('/') !== root)
    return parts.at(-1)!
  const dot = filename.lastIndexOf('.')
  return dot > 0 ? filename.slice(0, dot) : filename
}

function interpolate(
  template: string,
  item: Record<string, unknown>,
  fields: Record<string, unknown>,
  list?: ListOptionPart,
) {
  const limit = list?.kind === 'value' ? 1024 : 4096
  let expanded = 0
  const result = template.replace(
    templateToken,
    (_match, escaped: string | undefined, token: string) => {
      if (escaped) return escaped
      const value = Object.hasOwn(item, token)
        ? item[token]
        : access(fields, token.replace(/^fields\./, ''))
      if (list?.kind === 'value' && isRowField(token)) {
        if (typeof value === 'number' && !Number.isSafeInteger(value))
          throw new UserError(
            'Reference list row ' +
              list.row +
              ' needs a safe integer key. Quote the ID in the file and use a string field to preserve it exactly.',
          )
        if (
          (typeof value !== 'string' &&
            typeof value !== 'number' &&
            typeof value !== 'boolean') ||
          !String(value).trim()
        )
          throw new UserError(
            'Reference list row ' +
              list.row +
              ' needs a nonempty scalar value.',
          )
      }
      const text = value === undefined || value === null ? '' : String(value)
      // Stop repeated tokens expanding a large field before replace allocates the result.
      expanded += text.length
      if (list && expanded > limit) throw oversizedOption(list)
      return text
    },
  )
  if (list && result.length > limit) throw oversizedOption(list)
  return result
}
function oversizedOption({ row, kind }: ListOptionPart) {
  return new UserError(
    'Reference list row ' +
      row +
      ' has a ' +
      kind +
      ' longer than ' +
      (kind === 'value' ? '1,024' : '4,096') +
      ' characters.',
  )
}

interface Cursor {
  directories: string[]
  offset: number
}
function parseCursor(raw: string | undefined, root: string): Cursor {
  if (!raw) return { directories: [root], offset: 0 }
  let value: unknown
  try {
    value = JSON.parse(raw)
  } catch {
    throw new Error('Invalid reference continuation')
  }
  if (
    !isRecord(value) ||
    !Array.isArray(value.directories) ||
    !value.directories.length ||
    value.directories.length > 10000 ||
    !Number.isSafeInteger(value.offset) ||
    Number(value.offset) < 0 ||
    !value.directories.every(
      (path) =>
        typeof path === 'string' &&
        normalizeGitPath(path) === path &&
        (!root || path === root || path.startsWith(`${root}/`)),
    )
  )
    throw new Error('Invalid reference continuation')
  return value as unknown as Cursor
}

interface ReferenceInput {
  database: Database
  repositoryAccess: RepositoryAccessService
  user: RepositoryUser
  owner: string
  repo: string
  branch: string
  repoId?: string
  collection: string
  query: string
  valueTemplate: string
  labelTemplate: string
  searchFields: string[]
  selectedValues: string[]
  cursor?: string
  locale?: string
  authorizeFile?: (path: string) => Promise<void>
}

function fileOffset(cursor: string | undefined, sha: string) {
  if (!cursor) return 0
  let value: unknown
  try {
    value = JSON.parse(cursor)
  } catch {
    throw new UserError('Invalid reference continuation')
  }
  if (
    !isRecord(value) ||
    typeof value.sha !== 'string' ||
    typeof value.offset !== 'number' ||
    !Number.isSafeInteger(value.offset) ||
    value.offset < 1
  )
    throw new UserError('Invalid reference continuation')
  if (value.sha !== sha)
    throw new UserError('Reference list changed. Reload to continue.')
  return value.offset
}

function matchesSearch(
  input: ReferenceInput,
  query: string,
  item: Record<string, unknown>,
  fields: JsonObject,
) {
  return (
    !query ||
    input.searchFields.some((field) =>
      String(
        ['name', 'path', 'primary'].includes(field) ||
          (field === 'basename' && Object.hasOwn(item, field))
          ? (item[field] ?? '')
          : (access(fields, field.replace(/^fields\./, '')) ?? ''),
      )
        .toLowerCase()
        .includes(query),
    )
  )
}

export async function loadReferenceOptions(input: ReferenceInput) {
  const {
    api,
    repository,
    identity: admittedIdentity,
  } = await input.repositoryAccess.resolve(
    input.user,
    input.owner,
    input.repo,
    input.branch,
    input.repoId,
  )
  const configuration = await configurationStoreFor(
    input.repositoryAccess,
    input.database,
  ).get(
    api,
    input.owner,
    input.repo,
    input.branch,
    repository ? String(repository.id) : undefined,
    repository && admittedConfigurationScope(admittedIdentity),
  )
  if (!configuration) throw new Error('Repository configuration not found')
  const schema = findContentSchema(configuration.object, input.collection)
  if (!schema)
    throw new Error(`Reference collection ${input.collection} was not found`)
  const mediaSchemas = configuredMediaSchemas(configuration.object)
  const localization = contentI18n(schema)
  const locale = localization?.locales.some(
    (item) => item.code === input.locale,
  )
    ? input.locale
    : localization?.default
  const format =
    typeof schema.format === 'string' &&
    contentFormats.has(schema.format as ContentFormat)
      ? (schema.format as ContentFormat)
      : undefined
  const primary = getContentPrimaryField(schema)
  const fieldDefinitions = Array.isArray(schema.fields) ? schema.fields : []
  const selected = new Set(input.selectedValues)
  const query = input.query.toLowerCase()
  const options: Array<{ value: string; label: string }> = []
  if (schema.type === 'file') {
    if (!schema.list || (format !== 'json' && format !== 'yaml'))
      throw new UserError(
        'Reference list targets must be JSON or YAML files with list enabled.',
      )
    if (
      ![...input.valueTemplate.matchAll(templateToken)].some((match) =>
        isRowField(match[2]),
      )
    )
      throw new UserError(
        'Reference list fields need options.value with a unique row field such as {id}.',
      )
    const path = localizedPath(schema, schema.path, locale ?? '')
    if (!input.authorizeFile)
      throw new Error('Missing reference file authorization')
    await input.authorizeFile(path)
    // Reuse only raw source, after both access checks. Each picker still
    // applies its own locale, field transforms, search and key templates.
    const file = await readReferenceFileCached(
      api,
      input.owner,
      input.repo,
      JSON.stringify([
        repository?.id ?? configuration.repositoryId,
        input.branch,
        path,
      ]),
      Math.min(15_000, cachePolicy(input.database).branchHeadMs),
      async () => {
        const { sha, content } = await api.getFile(
          input.owner,
          input.repo,
          path,
          input.branch,
        )
        const encoded = content.replace(/\s/g, '')
        if (encoded && base64ByteLength(encoded) > 5_000_000)
          throw new UserError('Reference list exceeds the 5 MB entry limit.')
        return { sha, source: decodeBase64Utf8(encoded) }
      },
    )
    const start = fileOffset(input.cursor, file.sha)
    let document: JsonValue
    try {
      const parsed = parseContent(file.source, { format })
      document = format === 'yaml' ? toJsonValue(parsed) : (parsed as JsonValue)
    } catch {
      throw new UserError(
        'Reference list must contain valid ' + format.toUpperCase() + '.',
      )
    }
    const rows =
      localization?.scheme === 'fields'
        ? projectLocale(schema, document, locale!)
        : document
    if (!Array.isArray(rows))
      throw new UserError('Reference list must contain an array of objects.')
    if (rows.length > 10_000)
      throw new UserError('Reference list exceeds 10,000 rows.')
    const seen = new Map<string, number>()
    let cursor: string | undefined
    // Validate the entire list before returning any page. A later duplicate
    // would otherwise make an apparently valid selection ambiguous.
    for (const [index, row] of rows.entries()) {
      if (!isRecord(row))
        throw new UserError(
          'Reference list row ' + (index + 1) + ' must be an object.',
        )
      const fields = transformContentFields(
        fieldDefinitions,
        transformMediaFieldValues(fieldDefinitions, row, mediaSchemas, 'read'),
        'read',
        { initializeMissing: false, configuration: configuration.object },
      ) as JsonObject
      const primaryValue = primary ? access(fields, primary) : undefined
      const item = {
        path,
        locale,
        primary: primaryValue,
        name: fields.name ?? primaryValue,
      }
      // Keep the primary fallback for labels and searches only. A missing
      // {name} must never silently change the stored key.
      const value = interpolate(
        input.valueTemplate,
        { ...item, name: fields.name },
        fields,
        { row: index + 1, kind: 'value' },
      )
      const previous = seen.get(value)
      if (previous !== undefined)
        throw new UserError(
          'Reference list rows ' +
            previous +
            ' and ' +
            (index + 1) +
            ' have the same value. Choose a unique field.',
        )
      seen.set(value, index + 1)
      if (
        index < start ||
        (selected.size
          ? !selected.has(value)
          : !matchesSearch(input, query, item, fields))
      )
        continue
      if (options.length === MAX_OPTIONS) {
        cursor ??= JSON.stringify({ sha: file.sha, offset: index })
        continue
      }
      const label = interpolate(input.labelTemplate, item, fields, {
        row: index + 1,
        kind: 'label',
      })
      options.push({ value, label: label.trim() ? label : value })
    }
    return { options, ...(cursor ? { cursor } : {}) }
  }
  const root = collectionDirectoryPath(schema)
  const state = parseCursor(input.cursor, root)
  const view = isRecord(schema.view) ? schema.view : {}
  const node =
    isRecord(view.node) && typeof view.node.filename === 'string'
      ? view.node.filename
      : undefined
  // A configured field keeps the shorthand even when an entry omits its value.
  const deriveBasename =
    (input.valueTemplate.includes('{basename}') ||
      input.labelTemplate.includes('{basename}') ||
      input.searchFields.includes('basename')) &&
    !fieldDefinitions.some(
      (field) => isRecord(field) && field.name === 'basename',
    )
  // The default value is a path: resolve selected labels directly in their cached
  // parent directories instead of scanning the whole collection on every render.
  const selectedPaths = selected.size > 0 && input.valueTemplate === '{path}'
  const direct = !localization && selectedPaths
  if (direct && !input.cursor) {
    state.directories = [
      ...new Set(
        input.selectedValues
          .filter(
            (path) =>
              normalizeGitPath(path) === path &&
              (!root || path.startsWith(`${root}/`)),
          )
          .map((path) => path.split('/').slice(0, -1).join('/')),
      ),
    ]
    if (schema.subfolders === false)
      state.directories = state.directories.filter(
        (path) =>
          path === root ||
          Boolean(node && path.split('/').slice(0, -1).join('/') === root),
      )
  }
  const extension = typeof schema.extension === 'string' ? schema.extension : ''
  const excluded = new Set(Array.isArray(schema.exclude) ? schema.exclude : [])
  let visited = 0
  while (
    state.directories.length &&
    visited++ < MAX_DIRECTORIES &&
    options.length < MAX_OPTIONS
  ) {
    const directory = state.directories[0]
    const result = await localizedDirectory(
      input.database,
      {
        api,
        owner: input.owner,
        repo: input.repo,
        branch: input.branch,
        path: directory,
        repositoryId: configuration.repositoryId,
        context: 'collection',
        enabled: true,
        ...(!direct && node && schema.subfolders === false
          ? { nodeFilename: node }
          : {}),
      },
      schema,
      locale,
    )
    // Node enrichment includes immediate children's node files. When traversing
    // recursively, those are visited in their own directory and must not repeat.
    const entries = result.entries.filter(
      (entry) =>
        !excluded.has(entry.name) &&
        !(
          entry.type === 'file' &&
          localization?.scheme === 'files' &&
          excluded.has(
            canonicalEntryPath(schema, entry.path).split('/').at(-1)!,
          )
        ) &&
        (direct ||
          schema.subfolders === false ||
          (entry.type === 'file' && localization?.scheme === 'files'
            ? canonicalEntryPath(schema, entry.path)
            : entry.path
          )
            .split('/')
            .slice(0, -1)
            .join('/') === directory),
    )
    let index = state.offset
    for (; index < entries.length && options.length < MAX_OPTIONS; index++) {
      const entry = entries[index]
      if (entry.type === 'dir') {
        if (!direct && schema.subfolders !== false)
          state.directories.push(entry.path)
        continue
      }
      if (selectedPaths && !selected.has(entry.path)) continue
      if (
        direct &&
        schema.subfolders === false &&
        directory !== root &&
        entry.name !== node
      )
        continue
      if (
        entry.name === '.gitkeep' ||
        (extension && !entry.path.endsWith(`.${extension}`))
      )
        continue
      let fields: JsonObject = {}
      if (format && entry.content !== null) {
        try {
          const content = parseContent(entry.content, {
            format,
            delimiters: schema.delimiters as FrontmatterDelimiters | undefined,
          })
          const document = format.startsWith('yaml')
            ? toJsonValue(content)
            : (content as JsonValue)
          const parsed =
            localization?.scheme === 'fields'
              ? projectLocale(schema, document, locale!)
              : document
          if (isRecord(parsed)) {
            fields = transformContentFields(
              fieldDefinitions,
              transformMediaFieldValues(
                fieldDefinitions,
                parsed,
                mediaSchemas,
                'read',
              ),
              'read',
              {
                initializeMissing: false,
                configuration: configuration.object,
              },
            ) as JsonObject
          }
        } catch {
          continue
        }
      }
      if (!('date' in fields) && hasDatedFilename(schema.filename)) {
        const date = /^\d{4}-\d{2}-\d{2}/.exec(entry.name)?.[0]
        if (date) fields.date = date
      }
      const item: Record<string, unknown> = {
        locale,
        name: entry.name,
        path: entry.path,
        primary: primary ? access(fields, primary) : undefined,
      }
      if (deriveBasename && !Object.hasOwn(fields, 'basename')) {
        const path =
          localization?.scheme === 'files'
            ? canonicalEntryPath(schema, entry.path)
            : entry.path
        item.basename = entryBasename(path, root, node)
      }
      const option = {
        value: interpolate(input.valueTemplate, item, fields),
        label: interpolate(input.labelTemplate, item, fields),
      }
      if (!option.value || (selected.size && !selected.has(option.value)))
        continue
      if (!selected.size && !matchesSearch(input, query, item, fields)) continue
      options.push(option)
    }
    if (index >= entries.length) {
      state.directories.shift()
      state.offset = 0
    } else state.offset = index
    if (
      selected.size &&
      [...selected].every((value) =>
        options.some((option) => option.value === value),
      )
    ) {
      state.directories = []
      break
    }
  }
  if (state.directories.length > 10000)
    throw new Error(
      'Reference collection has too many directories to browse. Narrow its configured path.',
    )
  return {
    options,
    ...(state.directories.length ? { cursor: JSON.stringify(state) } : {}),
  }
}
