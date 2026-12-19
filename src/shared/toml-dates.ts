import { parse, TomlDate } from 'smol-toml'
import { isRecord } from './json'
import type { JsonValue } from './json'

// smol-toml handles the grammar and validates the file. Its Date objects lose
// fractional digits after milliseconds. A second, string-valued parse gives us
// the exact spelling at each native date node, even in inline tables and arrays.
const temporal =
  /\b(?:\d{4}-\d{2}-\d{2}(?:[Tt ]\d{2}:\d{2}(?::\d{2}(?:\.\d+)?)?(?:[Zz]|[+-]\d{2}:\d{2})?)?|\d{2}:\d{2}(?::\d{2}(?:\.\d+)?)?)(?=[ \t]*(?:[,\]}#\r\n]|$))/y
function quoteDates(source: string) {
  let result = '',
    start = 0
  // Only scan values. Brackets also delimit table names, where dates are keys.
  let arrayDepth = 0
  let expectingValue = false
  for (let i = 0; i < source.length;) {
    const c = source[i]
    if (c === '#') {
      const end = source.indexOf('\n', i)
      if (end < 0) break
      i = end + 1
    } else if (c === '"' || c === "'") {
      expectingValue = false
      const delimiter = source.startsWith(c.repeat(3), i) ? c.repeat(3) : c
      i += delimiter.length
      while (i < source.length && !source.startsWith(delimiter, i)) {
        i += c === '"' && source[i] === '\\' ? 2 : 1
      }
      i += delimiter.length
      if (delimiter.length === 3) while (source[i] === c) i++
    } else {
      if (/\s/.test(c)) {
        i++
        continue
      }
      temporal.lastIndex = i
      const token = expectingValue ? temporal.exec(source) : null
      if (c === '[' && expectingValue) arrayDepth++
      if (c === ']' && arrayDepth) arrayDepth--
      expectingValue = c === '=' || (arrayDepth > 0 && (c === '[' || c === ','))
      if (token) {
        result += source.slice(start, i) + '"' + token[0] + '"'
        start = i = temporal.lastIndex
      } else i++
    }
  }
  return start ? result + source.slice(start) : source
}

function mapValues(
  value: unknown,
  visit: (item: unknown, path: string, other: unknown) => unknown,
  other?: unknown,
  path = '',
): unknown {
  if (Array.isArray(value))
    return value.map((item, i) =>
      mapValues(
        item,
        visit,
        Array.isArray(other) ? other[i] : undefined,
        path + '[]',
      ),
    )
  if (isRecord(value) && !(value instanceof Date))
    return Object.fromEntries(
      Object.entries(value).map(([key, item]) => [
        key,
        mapValues(
          item,
          visit,
          isRecord(other) && Object.hasOwn(other, key) ? other[key] : undefined,
          path + '[' + JSON.stringify(key) + ']',
        ),
      ]),
    )
  return visit(value, path, other)
}

type Tokens = Map<string, { native: Set<string>; quoted: Set<string> }>
export function parseTomlDates(source: string, types?: Tokens) {
  const original = parse(source)
  if (!/\d{4}-\d{2}-\d{2}|\d{2}:\d{2}/.test(source)) return original
  const quoted = quoteDates(source)
  if (quoted === source) return original
  const strings = parse(quoted)
  return mapValues(
    original,
    (value, path, text) => {
      const native = value instanceof TomlDate
      if (
        native &&
        (typeof text !== 'string' ||
          new TomlDate(text).getTime() !== value.getTime())
      )
        throw new Error('Cannot preserve TOML date at ' + path)
      if (types && typeof text === 'string') {
        const field = types.get(path) ?? {
          native: new Set<string>(),
          quoted: new Set<string>(),
        }
        if ((native ? field.quoted : field.native).has(text))
          throw new Error(
            'Mixed quoted and native TOML dates with the same value at ' +
              path +
              '. Edit the source to preserve both types.',
          )
        if (native) field.native.add(text)
        else field.quoted.add(text)
        types.set(path, field)
      }
      return native ? text : value
    },
    strings,
  )
}

export function restoreTomlDates(value: JsonValue, source: string) {
  const types: Tokens = new Map()
  parseTomlDates(source, types)
  return mapValues(value, (text, path) => {
    if (typeof text !== 'string') return text
    const field = types.get(path)
    if (!field) return text
    if (
      field.native.size &&
      field.quoted.size &&
      !field.native.has(text) &&
      !field.quoted.has(text)
    )
      throw new Error(
        'Cannot infer the type of an edited value in a mixed TOML date list at ' +
          path +
          '. Edit the source to preserve both types.',
      )
    const native = field.native.has(text) || field.quoted.size === 0
    if (!native) return text
    // Never splice client-provided text into TOML. Require a full, valid
    // temporal literal even for a newly edited value in a native date field.
    temporal.lastIndex = 0
    if (temporal.exec(text)?.[0] !== text) return text
    // Browser pickers omit zero seconds. Include them on new native values
    // for TOML 1.0 readers, but never change an existing literal.
    const literal = field.native.has(text)
      ? text
      : text.replace(
          /^((?:\d{4}-\d{2}-\d{2}[Tt ])?\d{2}:\d{2})([Zz]|[+-]\d{2}:\d{2})?$/,
          '$1:00$2',
        )
    const date = new TomlDate(literal)
    if (!date.isValid()) return text
    date.toISOString = () => literal
    return date
  })
}
