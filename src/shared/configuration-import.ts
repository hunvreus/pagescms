import { dump } from 'js-yaml'

function record(value: unknown): Record<string, unknown> {
  if (!value || typeof value !== 'object' || Array.isArray(value))
    throw new Error('Expected a configuration object.')
  return value as Record<string, unknown>
}
const types: Record<string, string> = {
  string: 'string',
  text: 'text',
  markdown: 'rich-text',
  boolean: 'boolean',
  number: 'number',
  datetime: 'date',
  date: 'date',
  image: 'image',
  file: 'file',
  select: 'select',
  object: 'object',
}
type Field = Record<string, unknown> & {
  name: string
  type: string
  fields?: Field[]
}

function fields(
  value: unknown,
  warnings: Set<string>,
  parents: unknown[] = [],
): Field[] {
  if (parents.length >= 32 || parents.includes(value))
    throw new Error(
      'Field groups cannot be circular or nested more than 32 levels deep.',
    )
  if (!Array.isArray(value)) throw new Error('Missing fields.')
  const names = new Set<string>()
  return value.map((item) => {
    const f = record(item)
    const widget = f.widget ?? 'string'
    const allowed = [
      'name',
      'label',
      'widget',
      'required',
      'hint',
      'default',
      ...(widget === 'object' ? ['fields'] : []),
      ...(widget === 'select' ? ['options'] : []),
      ...(widget === 'image' || widget === 'file' || widget === 'select'
        ? ['multiple']
        : []),
    ]
    const unknown = Object.keys(f).filter((key) => !allowed.includes(key))
    if (unknown.length)
      throw new Error(
        `Field ${String(f.name)} uses unsupported settings: ${unknown.join(', ')}.`,
      )
    const type =
      typeof widget === 'string' && Object.hasOwn(types, widget)
        ? types[widget]
        : undefined
    if (!type || typeof f.name !== 'string')
      throw new Error(
        `Unsupported field ${String(f.name)} (${String(f.widget)}).`,
      )
    if (names.has(f.name)) throw new Error(`Duplicate field name "${f.name}".`)
    names.add(f.name)
    if ('required' in f && typeof f.required !== 'boolean')
      throw new Error(`Field ${f.name} needs a boolean required setting.`)
    const result: Field = { name: f.name, type }
    if (widget === 'markdown')
      warnings.add(
        'Markdown uses rich text. Check template tags and shortcodes before editing.',
      )
    if (typeof f.label === 'string') result.label = f.label
    if (typeof f.hint === 'string') result.description = f.hint
    // Decap fields are required unless explicitly disabled.
    result.required = f.required !== false
    if ('default' in f) result.default = f.default
    if (type === 'date' && widget === 'datetime')
      result.options = { time: true }
    if (type === 'object')
      result.fields = fields(f.fields, warnings, [...parents, value])
    if ('multiple' in f && typeof f.multiple !== 'boolean')
      throw new Error(`Field ${f.name} needs a boolean multiple setting.`)
    if ((type === 'image' || type === 'file') && f.multiple)
      result.options = { multiple: true }
    if (type === 'select') {
      if (!Array.isArray(f.options) || !f.options.length)
        throw new Error(`Field ${f.name} needs a list of options.`)
      result.options = {
        values: f.options,
        ...(f.multiple ? { multiple: true } : {}),
      }
    }
    return result
  })
}

function contentFormat(value: unknown) {
  switch (value) {
    case undefined:
      return undefined
    case 'frontmatter':
      return 'yaml-frontmatter'
    case 'yml':
      return 'yaml'
    case 'yaml':
    case 'toml':
    case 'json':
    case 'yaml-frontmatter':
    case 'toml-frontmatter':
    case 'json-frontmatter':
      return value
    default:
      throw new Error(`Unsupported format ${String(value)}.`)
  }
}

function slugWarnings(value: unknown): Array<string> {
  if (value === undefined) return []
  const settings = record(value)
  for (const [key, setting] of Object.entries(settings)) {
    if (key === 'encoding' && (setting === 'ascii' || setting === 'unicode'))
      continue
    if (key === 'clean_accents' && typeof setting === 'boolean') continue
    if (key === 'sanitize_replacement' && typeof setting === 'string') continue
    throw new Error(`Unsupported global slug setting: ${key}.`)
  }
  if (!Object.keys(settings).length) return []
  return [
    'Global slug settings do not transfer. Check the generated filename and URL of a new entry.',
  ]
}

function hasIdentifier(items: Field[], path: unknown) {
  if (typeof path !== 'string' || !path.trim()) return false
  let field: Field | undefined
  for (const name of path.split('.')) {
    field = items.find((item) => item.name === name)
    if (!field) return false
    items = field.fields ?? []
  }
  return field && ['string', 'text', 'number', 'date'].includes(field.type)
}

function fixedFile(
  value: unknown,
  warnings: Set<string>,
  collection?: Record<string, unknown>,
) {
  const f = record(value)
  if (typeof f.name !== 'string' || typeof f.file !== 'string')
    throw new Error('Expected a file name and path.')
  if (
    Object.keys(f).some(
      (key) => !['name', 'label', 'file', 'fields', 'format'].includes(key),
    )
  )
    throw new Error(`File ${f.name} has unsupported settings.`)
  const format = contentFormat(f.format) ?? contentFormat(collection?.format)
  return {
    name: collection ? `${String(collection.name)}-${f.name}` : f.name,
    label: f.label ?? f.name,
    type: 'file',
    path: f.file,
    ...(format && { format }),
    operations: {
      delete: false,
      ...(collection?.create === false && { create: false }),
    },
    fields: fields(f.fields, warnings),
  }
}

function mediaPaths(config: Record<string, unknown>) {
  if (config.media_folder === undefined && config.public_folder === undefined)
    return
  if (typeof config.media_folder !== 'string')
    throw new Error('Expected a media_folder path.')
  const trimEnd = (path: string) => {
    let end = path.length
    while (end && path[end - 1] === '/') end--
    return path.slice(0, end)
  }
  const input = trimEnd(config.media_folder.replace(/^\/+/, ''))
  const output = config.public_folder
  if (output === undefined) return { input, output: `/${input}` }
  if (typeof output !== 'string')
    throw new Error('Expected a public_folder path.')
  return { input, output: output === '' ? '' : trimEnd(output) || '/' }
}

// Both the browser importer and automatic repository setup map parsed CMS
// settings here. Each caller handles YAML parsing and validates its draft.
export function convertCmsConfiguration(input: unknown): {
  source: string
  warnings: Array<string>
} {
  const config = record(input)
  const collections = config.collections === undefined ? [] : config.collections
  const singletons = config.singletons === undefined ? [] : config.singletons
  if (!Array.isArray(collections) || !Array.isArray(singletons))
    throw new Error('Expected lists for collections and singletons.')
  const content: Array<Record<string, unknown>> = []
  if (config.i18n || config.media_library || config.media_libraries)
    throw new Error('Localization and external media need manual mapping.')
  const warnings = new Set(slugWarnings(config.slug))
  if (config.publish_mode && config.publish_mode !== 'simple')
    warnings.add(
      'Editorial workflow settings and unpublished entries do not transfer. Review open pull requests before switching.',
    )
  for (const item of collections) {
    const c = record(item)
    const unsupported = Object.keys(c).filter(
      (key) =>
        ![
          'name',
          'label',
          'create',
          'format',
          'delete',
          ...('files' in c
            ? ['files']
            : ['folder', 'fields', 'extension', 'identifier_field', 'slug']),
        ].includes(key),
    )
    if (unsupported.length)
      throw new Error(
        `Collection ${String(c.name)} uses unsupported settings: ${unsupported.join(', ')}.`,
      )
    if (typeof c.name !== 'string')
      throw new Error('Collection name is missing.')
    for (const operation of ['create', 'delete']) {
      if (operation in c && typeof c[operation] !== 'boolean')
        throw new Error(
          `Collection ${c.name} needs a boolean ${operation} setting.`,
        )
    }
    if (typeof c.folder === 'string') {
      const format = contentFormat(c.format)
      const slug = c.slug ?? '{{slug}}'
      if (slug !== '{{slug}}' && slug !== '{{year}}-{{month}}-{{day}}-{{slug}}')
        throw new Error('Unsupported filename template.')
      if (slug !== '{{slug}}')
        warnings.add(
          'Dated filenames use the creation date. Verify URLs for backdated posts.',
        )
      const mapped = fields(c.fields, warnings)
      if ('identifier_field' in c && !hasIdentifier(mapped, c.identifier_field))
        throw new Error(
          `Collection ${c.name} needs an identifier_field that points to a string, text, number or date field.`,
        )
      const stem =
        slug === '{{slug}}' ? '{primary}' : '{year}-{month}-{day}-{primary}'
      const extension =
        c.extension ??
        (format === 'yaml'
          ? 'yml'
          : format === 'toml' || format === 'json'
            ? format
            : 'md')
      if (typeof extension !== 'string' || !/^[a-z0-9]+$/i.test(extension))
        throw new Error('Unsupported file extension.')
      content.push({
        name: c.name,
        label: c.label ?? c.name,
        type: 'collection',
        path: c.folder,
        fields: mapped,
        filename: `${stem}.${extension}`,
        ...(format && { format }),
        operations: { create: c.create === true, delete: c.delete !== false },
        ...(typeof c.identifier_field === 'string'
          ? { view: { primary: c.identifier_field } }
          : {}),
      })
    } else if (Array.isArray(c.files) && c.files.length) {
      for (const file of c.files) content.push(fixedFile(file, warnings, c))
    } else throw new Error(`Collection ${c.name} has no folder or files.`)
  }
  for (const file of singletons) content.push(fixedFile(file, warnings))
  const names = new Set<string>()
  for (const item of content) {
    const name = String(item.name)
    if (names.has(name)) throw new Error(`Duplicate content name "${name}".`)
    names.add(name)
  }
  if (content.length === 0) throw new Error('No collections found.')
  const media = mediaPaths(config)
  const source = dump({ ...(media && { media }), content })
  return { source, warnings: [...warnings] }
}
