import {
  canonicalEntryPath,
  contentI18n,
  localeDirectory,
  localizedPath,
} from '#/lib/i18n'
import { joinGitPath } from '#/shared/git-path'
import { projectDirectory } from './localized-directory'
import type { RepositoryApi } from '../repository/provider'
import type { ContentSchema } from '#/shared/configuration-content'

type Entry = { type: 'dir' | 'file'; name: string; path: string }

export function visibleCollectionEntries<T extends Entry>(
  raw: T[],
  schema: ContentSchema,
  directory: string,
  nodeFilename: string | undefined,
  hideDirs: unknown,
) {
  const localized = contentI18n(schema)?.scheme === 'files'
  let entries = raw.map((entry) => {
    const canonical =
      entry.type === 'file' && localized
        ? canonicalEntryPath(schema, entry.path)
        : entry.path
    const separator = canonical.lastIndexOf('/')
    const parentPath = separator === -1 ? '' : canonical.slice(0, separator)
    return {
      ...entry,
      parentPath,
      canonicalName: canonical.slice(canonical.lastIndexOf('/') + 1),
      isNode:
        entry.type === 'file' &&
        canonical.slice(canonical.lastIndexOf('/') + 1) === nodeFilename &&
        parentPath !== directory,
    }
  })
  if (nodeFilename) {
    entries = entries.filter(
      (entry) =>
        entry.isNode ||
        entry.parentPath === schema.path ||
        entry.canonicalName !== nodeFilename,
    )
    const nodeParents = new Set(
      entries.filter((entry) => entry.isNode).map((entry) => entry.parentPath),
    )

    if (hideDirs === 'all') {
      entries = entries.filter((entry) => entry.type !== 'dir')
    } else if (hideDirs === 'nodes') {
      entries = entries.filter(
        (entry) => entry.type !== 'dir' || !nodeParents.has(entry.path),
      )
    } else if (hideDirs === 'others') {
      entries = entries.filter(
        (entry) => entry.type !== 'dir' || nodeParents.has(entry.path),
      )
    }
  }
  const extension =
    typeof schema.extension === 'string' && schema.extension
      ? `.${schema.extension}`
      : ''
  const excluded = new Set(
    Array.isArray(schema.exclude)
      ? schema.exclude.filter(
          (value): value is string => typeof value === 'string',
        )
      : [],
  )

  return entries.filter((entry) => {
    if (
      entry.name === '.gitkeep' ||
      excluded.has(entry.name) ||
      excluded.has(entry.canonicalName)
    )
      return false
    return entry.type === 'dir'
      ? schema.subfolders !== false
      : !extension || entry.path.endsWith(extension)
  })
}

// Inspect one level at the same revision as the parent. A failed or incomplete
// check must never prevent an editor from opening a directory.
export async function checkCollectionChildren(
  api: RepositoryApi,
  owner: string,
  repo: string,
  revision: string,
  schema: ContentSchema,
  paths: string[],
  nodeFilename: string | undefined,
  hideDirs: unknown,
  locale?: string,
) {
  const checked = new Map<string, boolean>()
  if (!paths.length || !api.getDirectoryMetadata) return checked
  try {
    const settings = contentI18n(schema)
    const selected = locale ?? settings?.default ?? ''
    const localized = settings?.scheme === 'files'
    const parentMode =
      localized &&
      settings.path?.type === 'folder' &&
      settings.path.position === 'parent'
    const physical = paths.map((path) =>
      localized ? localeDirectory(schema, path, selected) : path,
    )
    const metadata = await api.getDirectoryMetadata(
      owner,
      repo,
      revision,
      parentMode ? [...new Set([...physical, ...paths])] : physical,
    )
    const read = (path: string) =>
      metadata
        .get(path)
        ?.map((item) => ({ ...item, path: joinGitPath(path, item.name) }))
    const pending = new Map<string, Entry[]>()
    const nodeParents = new Map<string, string>()
    for (const [index, path] of paths.entries()) {
      const primary = read(physical[index])
      const secondary = parentMode ? read(path) : undefined
      if (!primary || (parentMode && !secondary)) continue
      const rows = projectDirectory(schema, path, selected, primary, secondary)
      const visible = visibleCollectionEntries(
        rows,
        schema,
        path,
        nodeFilename,
        hideDirs,
      )
      if (
        !nodeFilename ||
        visible.some((row) => row.type === 'file') ||
        !rows.some((row) => row.type === 'dir')
      ) {
        checked.set(path, visible.length > 0)
        continue
      }
      // Nested folders may be hidden or replaced by their node files.
      pending.set(path, rows)
      for (const row of rows) {
        if (row.type !== 'dir') continue
        const node = joinGitPath(row.path, nodeFilename)
        nodeParents.set(
          localized ? localizedPath(schema, node, selected) : node,
          path,
        )
      }
    }
    if (nodeParents.size) {
      const nodes = await api.getFiles(
        owner,
        repo,
        revision,
        [...nodeParents.keys()],
        false,
      )
      for (const node of nodes) {
        const parent = nodeParents.get(node.path)
        if (parent !== undefined && node.type === 'file')
          pending.get(parent)?.push(node)
      }
      for (const [path, rows] of pending)
        checked.set(
          path,
          visibleCollectionEntries(rows, schema, path, nodeFilename, hideDirs)
            .length > 0,
        )
    }
  } catch {
    // Retain lazy expansion for any rows we could not classify.
  }
  return checked
}
