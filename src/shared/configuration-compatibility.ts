import { isRecord } from '#/shared/json'
import { resolveComponentShape } from '#/shared/configuration-components'

export function normalizeLegacyCommit(owner: Record<string, unknown>) {
  if (!isRecord(owner.commit) || !Object.hasOwn(owner.commit, 'message'))
    return owner

  const { message, ...commit } = owner.commit
  if (
    (commit.templates == null || typeof commit.templates !== 'object') &&
    isRecord(message)
  )
    commit.templates = message
  return { ...owner, commit }
}

export function normalizeLegacySettings(
  configuration: Record<string, unknown>,
) {
  const { settings: raw, hide, cache } = configuration
  if (raw != null && typeof raw !== 'boolean' && !isRecord(raw)) return raw

  const settings = isRecord(raw) ? { ...raw } : {}
  if (raw === false) settings.config = false
  if (settings.cache == null && typeof cache === 'boolean')
    settings.cache = cache
  if (settings.config == null) {
    const hidden = typeof hide === 'boolean' ? hide : settings.hide
    if (typeof hidden === 'boolean') settings.config = !hidden
  }
  return normalizeLegacyCommit(settings)
}

function pathEnd(path: string) {
  let end = path.length
  while (end > 0 && path[end - 1] === '/') end--
  return end
}

function trimPath(path: string) {
  const end = pathEnd(path)
  let start = 0
  while (start < end && path[start] === '/') start++
  return path.slice(start, end)
}

export function normalizeMediaOutput(path: string) {
  return path.slice(0, pathEnd(path)) || (path ? '/' : '')
}

function normalizeMedia(value: unknown) {
  if (!isRecord(value)) return value

  const media = { ...normalizeLegacyCommit(value) }
  if (typeof media.input === 'string') media.input = trimPath(media.input)
  if (typeof media.output === 'string')
    media.output = normalizeMediaOutput(media.output)
  return media
}

export function configurationForValidation(configuration: unknown) {
  const componentIssues: { path: PropertyKey[]; message: string }[] = []
  if (!isRecord(configuration)) return { configuration, componentIssues }

  const normalized = { ...configuration }
  const components = isRecord(configuration.components)
    ? configuration.components
    : {}

  function normalizeField(
    value: unknown,
    path: PropertyKey[],
    block = false,
  ): unknown {
    if (!isRecord(value)) return value

    const field = { ...value }
    if (Array.isArray(field.fields))
      field.fields = field.fields.map((item, index) =>
        normalizeField(item, [...path, 'fields', index]),
      )
    if (Array.isArray(field.blocks))
      field.blocks = field.blocks.map((item, index) =>
        normalizeField(item, [...path, 'blocks', index], true),
      )
    if (block) return field

    if (
      typeof field.component === 'string' &&
      /^[a-zA-Z0-9_-]+$/.test(field.component)
    ) {
      if (field.type !== undefined || field.blockKey !== undefined) {
        try {
          const inherited = resolveComponentShape(
            { component: field.component },
            components,
          )
          const type =
            inherited.type === undefined ? field.type : inherited.type
          if (
            (type === 'block' && field.blockKey !== undefined) ||
            (inherited.type === undefined && field.type !== undefined)
          ) {
            field.type = type
            delete field.component
            // Validate authored children here and inherited children at their definition.
            if (
              type === 'block' &&
              field.blocks === undefined &&
              Array.isArray(inherited.blocks)
            )
              field.blocks = []
            if (
              type === 'object' &&
              field.fields === undefined &&
              Array.isArray(inherited.fields)
            )
              field.fields = []
          } else if (inherited.type !== undefined) delete field.type
        } catch (error) {
          componentIssues.push({
            path: [...path, 'component'],
            message:
              error instanceof Error
                ? error.message
                : 'Invalid component reference',
          })
          delete field.type
          delete field.blockKey
        }
      }
    }
    if (
      field.type === undefined &&
      field.component === undefined &&
      Array.isArray(field.fields) &&
      field.fields.length > 0
    ) {
      field.type = 'object'
    }
    return field
  }

  function normalizeContent(value: unknown, path: PropertyKey[]): unknown {
    if (!isRecord(value)) return value

    if (value.type === 'group')
      return Array.isArray(value.items)
        ? {
            ...value,
            items: value.items.map((item, index) =>
              normalizeContent(item, [...path, 'items', index]),
            ),
          }
        : value

    const item = { ...normalizeLegacyCommit(value) }
    if (typeof item.path === 'string') item.path = trimPath(item.path)
    if (Array.isArray(item.fields))
      item.fields = item.fields.map((field, index) =>
        normalizeField(field, [...path, 'fields', index]),
      )
    return item
  }

  const settings = normalizeLegacySettings(configuration)
  if (
    configuration.settings !== undefined ||
    (isRecord(settings) && Object.keys(settings).length > 0)
  )
    normalized.settings = settings
  if (typeof normalized.cache === 'boolean') delete normalized.cache
  if (isRecord(normalized.components))
    normalized.components = Object.fromEntries(
      Object.entries(components).map(([key, value]) => [
        key,
        normalizeField(value, ['components', key]),
      ]),
    )
  if (Array.isArray(normalized.content))
    normalized.content = normalized.content.map((item, index) =>
      normalizeContent(item, ['content', index]),
    )
  if (typeof normalized.media === 'string')
    normalized.media = trimPath(normalized.media)
  else if (Array.isArray(normalized.media))
    normalized.media = normalized.media.map(normalizeMedia)
  else if (isRecord(normalized.media))
    normalized.media = normalizeMedia(normalized.media)

  return { configuration: normalized, componentIssues }
}
