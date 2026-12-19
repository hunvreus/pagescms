import { contentI18n } from './i18n'
import { isRecord } from '#/shared/json'
import type { JsonValue, JsonObject } from '#/shared/json'
import {
  dateView,
  needsDateSource,
  preserveDate,
  transformDateValue,
} from './date-field'

type Schema = Record<string, unknown>
type Document = JsonObject | JsonValue[]
type Visit = (field: Schema, path: string, value: string | null) => JsonValue

// Paths include the block kind and locale. Count occurrences across a list
// instead of binding values to array indices, which change during reordering.
function mapDates(schema: Schema, document: Document, visit: Visit): Document {
  const locales = contentI18n(schema)?.locales
  function walk(node: Schema, value: JsonValue, path: string): JsonValue {
    if (node.localized === true && isRecord(value))
      return Object.fromEntries(
        Object.entries(value).map(([locale, item]) => [
          locale,
          locales && !locales.some((candidate) => candidate.code === locale)
            ? item
            : walk(
                { ...node, localized: false },
                item,
                path + '@' + JSON.stringify(locale),
              ),
        ]),
      )
    if (node.list && Array.isArray(value))
      return value.map((item) =>
        walk({ ...node, list: false }, item, path + '[]'),
      )
    if (node.type === 'date' && (typeof value === 'string' || value === null))
      return visit(node, path, value)
    if (!isRecord(value)) return value
    if (node.type === 'block') {
      const kind =
        value[typeof node.blockKey === 'string' ? node.blockKey : '_block']
      const block =
        Array.isArray(node.blocks) &&
        node.blocks.find((item) => isRecord(item) && item.name === kind)
      if (!isRecord(block)) return value
      node = block
      path += '#' + JSON.stringify(kind)
    }
    if (!Array.isArray(node.fields)) return value
    const result = { ...value }
    for (const field of node.fields) {
      if (
        !isRecord(field) ||
        typeof field.name !== 'string' ||
        !Object.hasOwn(value, field.name)
      )
        continue
      result[field.name] = walk(
        field,
        value[field.name],
        path + '[' + JSON.stringify(field.name) + ']',
      )
    }
    return result
  }
  return walk(schema, document, '') as Document
}

function containsDate(schema: Schema): boolean {
  return (
    schema.type === 'date' ||
    [schema.fields, schema.blocks].some(
      (children) =>
        Array.isArray(children) &&
        children.some((item) => isRecord(item) && containsDate(item)),
    )
  )
}

export function needsOriginalDates(schema: Schema, document: Document) {
  if (!containsDate(schema)) return false
  let needed = false
  mapDates(schema, document, (field, _, value) => {
    needed ||= needsDateSource(value, field)
    return value
  })
  return needed
}

// Compare against the actual repository revision on the server. The client
// uses its saved baseline only to give the same validation feedback.
export function preserveEntryDates(
  schema: Schema,
  document: Document,
  original: Document,
  stored: boolean,
) {
  if (!containsDate(schema)) return document
  const remaining = new Map<string, { raw: string | null; count: number }>()
  mapDates(schema, original, (field, path, raw) => {
    const editor = stored ? transformDateValue(raw, field, 'read') : raw
    if (
      !needsDateSource(editor, field) ||
      (raw && !dateView(raw, field, stored))
    )
      return raw
    const key = JSON.stringify([path, editor])
    const prior = remaining.get(key)
    if (prior && prior.raw !== raw)
      throw new Error(
        'Ambiguous stored dates at ' +
          path +
          '. Edit the source to preserve both formats.',
      )
    remaining.set(key, { raw, count: (prior?.count ?? 0) + 1 })
    return raw
  })
  if (!remaining.size) return document
  return mapDates(schema, document, (_, path, value) => {
    const item = remaining.get(JSON.stringify([path, value]))
    if (!item?.count) return value
    item.count--
    return preserveDate(item.raw)
  })
}
