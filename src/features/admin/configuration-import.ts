import { CORE_SCHEMA, dump, load } from 'js-yaml'
import { validateConfigurationSource } from '#/shared/configuration-source'

export const importLimit = 256 * 1024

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
function fields(value: unknown): Array<Record<string, unknown>> {
  if (!Array.isArray(value)) throw new Error('Missing fields.')
  return value.map((item) => {
    const f = record(item)
    const allowed = [
      'name',
      'label',
      'widget',
      'required',
      'hint',
      'default',
      'fields',
      'options',
      'multiple',
    ]
    const unknown = Object.keys(f).filter((key) => !allowed.includes(key))
    if (unknown.length)
      throw new Error(
        `Field ${String(f.name)} uses unsupported settings: ${unknown.join(', ')}.`,
      )
    const widget = String(f.widget ?? 'string')
    const type = Object.hasOwn(types, widget) ? types[widget] : undefined
    if (!type || typeof f.name !== 'string')
      throw new Error(
        `Unsupported field ${String(f.name)} (${String(f.widget)}).`,
      )
    const result: Record<string, unknown> = { name: f.name, type }
    if (typeof f.label === 'string') result.label = f.label
    if (typeof f.hint === 'string') result.description = f.hint
    // Decap fields are required unless explicitly disabled.
    result.required = f.required !== false
    if ('default' in f) result.default = f.default
    if (type === 'date' && widget === 'datetime')
      result.options = { time: true }
    if (type === 'object') result.fields = fields(f.fields)
    if (type === 'select')
      result.options = {
        values: f.options,
        ...(f.multiple ? { multiple: true } : {}),
      }
    return result
  })
}

// The two CMSs share the same folder and file collection format. Only carry
// content fields and local media over, never authentication or build settings.
export function importConfiguration(input: string) {
  if (input.length > importLimit) throw new Error('Configuration too large.')
  const config = record(load(input, { schema: CORE_SCHEMA, maxAliases: 0 }))
  if (!Array.isArray(config.collections))
    throw new Error('Expected a collections list.')
  const content: Array<Record<string, unknown>> = []
  if (config.i18n || config.media_library || config.slug)
    throw new Error(
      'Localization, custom slugs and external media need manual mapping.',
    )
  for (const item of config.collections as Array<unknown>) {
    const c = record(item)
    const unsupported = Object.keys(c).filter(
      (key) =>
        ![
          'name',
          'label',
          'folder',
          'files',
          'fields',
          'create',
          'extension',
          'format',
          'delete',
          'identifier_field',
          'slug',
        ].includes(key),
    )
    if (unsupported.length)
      throw new Error(
        `Collection ${String(c.name)} uses unsupported settings: ${unsupported.join(', ')}.`,
      )
    if (typeof c.name !== 'string')
      throw new Error('Collection name is missing.')
    if (typeof c.folder === 'string' && !c.files) {
      if (
        c.format &&
        !['frontmatter', 'json', 'yaml', 'yml'].includes(String(c.format))
      )
        throw new Error(`Unsupported format ${String(c.format)}.`)
      const slug = c.slug ?? '{{slug}}'
      if (slug !== '{{slug}}' && slug !== '{{year}}-{{month}}-{{day}}-{{slug}}')
        throw new Error('Unsupported filename template.')
      const stem =
        slug === '{{slug}}' ? '{primary}' : '{year}-{month}-{day}-{primary}'
      const extension =
        c.extension ??
        (c.format === 'json'
          ? 'json'
          : c.format === 'yaml' || c.format === 'yml'
            ? 'yml'
            : 'md')
      if (typeof extension !== 'string' || !/^[a-z0-9]+$/i.test(extension))
        throw new Error('Unsupported file extension.')
      content.push({
        name: c.name,
        label: c.label ?? c.name,
        type: 'collection',
        path: c.folder,
        fields: fields(c.fields),
        filename: `${stem}.${extension}`,
        ...(c.format
          ? {
              format:
                c.format === 'frontmatter'
                  ? 'yaml-frontmatter'
                  : c.format === 'yml'
                    ? 'yaml'
                    : c.format,
            }
          : {}),
        operations: { create: c.create === true, delete: c.delete !== false },
        ...(typeof c.identifier_field === 'string'
          ? { view: { primary: c.identifier_field } }
          : {}),
      })
    } else if (!c.folder && Array.isArray(c.files) && c.files.length) {
      for (const file of c.files) {
        const f = record(file)
        if (typeof f.name !== 'string' || typeof f.file !== 'string')
          throw new Error('Expected a file name and path.')
        if (
          Object.keys(f).some(
            (key) => !['name', 'label', 'file', 'fields'].includes(key),
          )
        )
          throw new Error(`File ${String(f.name)} has unsupported settings.`)
        content.push({
          name: `${c.name}-${String(f.name)}`,
          label: f.label ?? f.name,
          type: 'file',
          path: f.file,
          fields: fields(f.fields),
        })
      }
    } else throw new Error(`Collection ${c.name} has no folder or files.`)
  }

  if (content.length === 0) throw new Error('No collections found.')
  const source = dump({
    ...(typeof config.media_folder === 'string'
      ? {
          media: {
            input: config.media_folder.replace(/^\/+|\/+$/g, ''),
            output:
              typeof config.public_folder === 'string'
                ? config.public_folder.replace(/\/$/, '') || '/'
                : `/${config.media_folder.replace(/^\/+|\/+$/g, '')}`,
          },
        }
      : {}),
    content,
  })
  const issue = validateConfigurationSource(source).diagnostics.find(
    (item) => item.severity === 'error',
  )
  if (issue) throw new Error(issue.message)
  return source
}
