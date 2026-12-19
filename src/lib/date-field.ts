import { TZDateMini, tzOffset } from '@date-fns/tz'
import { format as formatDate, isValid, parse } from 'date-fns'
import { isRecord } from '#/shared/json'

type Field = Record<string, unknown>
const minute = 60_000
const day = 1440 * minute
const calendar = 'yyyy-MM-dd'
const clock = "yyyy-MM-dd'T'HH:mm"
const iso =
  /^(\d{4}-\d{2}-\d{2})(?:[Tt ](\d{2}:\d{2})(?::(\d{2})(?:\.(\d{1,9}))?)?([Zz]|[+-]\d{2}:?\d{2})?)?$/
const tokens = /'(''|[^'])*'|X+|x+|S+|[a-zA-Z]/g

function settings(field: Field) {
  return (field.options ?? {}) as Field
}

export function dateInputFormat(field: Field) {
  return settings(field).time ? clock : calendar
}

function pattern(field: Field) {
  const { format, timezone } = settings(field)
  return typeof format === 'string'
    ? format
    : timezone
      ? clock + 'XXX'
      : dateInputFormat(field)
}

function offsetToken(fmt: string) {
  return fmt.match(tokens)?.find((token) => /^[Xx]/.test(token))
}

export function timezoneIssue(options: Field) {
  const { timezone: zone, time, format: fmt } = options
  if (zone === undefined) return
  if (time !== true) return 'A timezone requires time: true.'
  if (typeof zone !== 'string' || !/^[A-Za-z][\w+./-]*$/.test(zone))
    return 'Use UTC or a named timezone.'
  try {
    new Intl.DateTimeFormat('en', { timeZone: zone })
  } catch {
    return 'Use UTC or a named timezone.'
  }
  if (
    fmt !== undefined &&
    (typeof fmt !== 'string' ||
      !['y', 'M', 'd'].every((token) => fmt.match(tokens)?.includes(token)) ||
      !offsetToken(fmt) ||
      !fmt.match(tokens)?.some((t) => /^[HhKk]/.test(t)) ||
      !fmt.match(tokens)?.includes('m') ||
      !safeClockFormat(fmt))
  )
    return 'Use a datetime format with hours, minutes and a timezone offset (XXX).'
}

// The editor must be able to read back the same wall clock and offset.
// A token check alone accepts e.g. a 12-hour clock without AM/PM.
function safeClockFormat(fmt: string) {
  try {
    for (const hour of [0, 21]) {
      const wall = Date.UTC(2026, 10, 24, hour, 24)
      const value = formatted(
        { wall, offset: 345, seconds: false, fraction: '' },
        fmt,
      )
      const roundTrip = storedParts(value, fmt)
      if (roundTrip?.wall !== wall || roundTrip.offset !== 345) return false
    }
    return true
  } catch {
    return false
  }
}

export function zoneName(field: Field) {
  const opts = settings(field)
  return typeof opts.timezone === 'string' ? opts.timezone : undefined
}

export function offsetLabel(offset: number) {
  const absolute = Math.abs(offset)
  return (
    (offset < 0 ? '-' : '+') +
    String(Math.floor(absolute / 60)).padStart(2, '0') +
    ':' +
    String(absolute % 60).padStart(2, '0')
  )
}

// Wall clocks are represented on a UTC scale, without applying the runtime
// timezone. Only an explicit offset turns one into an instant.
function wallTime(value: string) {
  const parts = iso.exec(value)
  if (!parts || parts[5]) return
  const normalized =
    parts[1] +
    'T' +
    (parts.at(2) ?? '00:00') +
    ':' +
    (parts.at(3) ?? '00') +
    '.' +
    (parts.at(4) ?? '').padEnd(3, '0').slice(0, 3)
  const date = new Date(normalized + 'Z')
  if (
    !isValid(date) ||
    date.toISOString() !== normalized + 'Z' ||
    parts[1].startsWith('0000')
  )
    return
  return date.getTime()
}

function minutes(token: string) {
  if (token.toUpperCase() === 'Z') return 0
  const match = /^([+-])(\d{2})(?::?(\d{2}))?$/.exec(token)
  if (!match || Number(match[2]) > 23 || Number(match[3]) > 59) return
  return (
    (match[1] === '-' ? -1 : 1) *
    (Number(match[2]) * 60 + Number(match.at(3) ?? 0))
  )
}

export function possibleOffsets(local: string, zone: string) {
  const wall = wallTime(local)
  if (wall === undefined) return []
  // Sample both sides of a transition. Accept an offset only if the resulting
  // instant projects back to the exact requested clock, including half-hour folds.
  const probes = [wall - day, wall, wall + day]
  const offsets = new Set(probes.map((t) => tzOffset(zone, new Date(t))))
  return [...offsets].filter(
    (offset) =>
      Number.isInteger(offset) &&
      tzOffset(zone, new Date(wall - offset * minute)) === offset,
  )
}

type Parts = {
  wall: number
  offset?: number
  fraction: string
  seconds: boolean
}

function isoParts(value: string): Parts | undefined {
  const match = iso.exec(value)
  if (!match) return
  const offset = match[5] ? minutes(match[5]) : undefined
  if (match[5] && offset === undefined) return
  const wall = wallTime(match[5] ? value.slice(0, -match[5].length) : value)
  if (wall !== undefined)
    return { wall, offset, seconds: !!match[3], fraction: match.at(4) ?? '' }
}

function storedParts(value: string, fmt: string): Parts | undefined {
  if (value.length > 512) return
  const token = offsetToken(fmt)
  try {
    const parsed = parse(
      value,
      fmt,
      new TZDateMini(Date.UTC(2000, 0, 1), 'UTC'),
    )
    if (!isValid(parsed)) return
    let offset: number | undefined
    if (token) {
      // Only accept the offset at the token's position. A date can also contain
      // a literal Z, a dash before the month, or a signed year.
      for (const candidate of value.match(/Z|[+-]\d\d(?::?\d\d)?/g) ?? []) {
        const n = minutes(candidate)
        if (n === undefined) continue
        const literal = fmt.replace(tokens, (t) =>
          t === token ? "'" + candidate + "'" : t,
        )
        const local = parse(
          value,
          literal,
          new TZDateMini(Date.UTC(2000, 0, 1), 'UTC'),
        )
        if (+local === +parsed + n * minute) {
          offset = n
          break
        }
      }
      if (offset === undefined) return
    }
    const ft: string[] = fmt.match(tokens) ?? []
    return {
      wall: +parsed + (offset ?? 0) * minute,
      offset,
      seconds: ft.includes('s'),
      fraction: ft.some((t) => t.startsWith('S'))
        ? parsed.toISOString().slice(20, 23)
        : '',
    }
  } catch {
    return
  }
}

function partsOf(value: string, field: Field, stored = false) {
  const fmt = pattern(field)
  if (
    (stored ||
      (!settings(field).time && value.length > 10) ||
      (offsetToken(fmt) && iso.exec(value)?.[5])) &&
    fmt !== calendar &&
    !fmt.startsWith(clock)
  )
    return storedParts(value, fmt) ?? isoParts(value)
  return isoParts(value) ?? storedParts(value, fmt)
}

function asLocal(parts: Parts, time: boolean) {
  const date = new Date(parts.wall).toISOString()
  if (!time) return date.slice(0, 10)
  return (
    date.slice(0, parts.seconds ? 19 : 16) +
    (parts.fraction ? '.' + parts.fraction : '')
  )
}

function projected(parts: Parts, zone?: string) {
  if (!zone || parts.offset === undefined) return parts
  const instant = parts.wall - parts.offset * minute
  const offset = tzOffset(zone, new Date(instant))
  return Number.isInteger(offset)
    ? { ...parts, wall: instant + offset * minute, offset }
    : parts
}

export function dateSortKey(value: string, field: Field) {
  const parts = partsOf(value, field, true)
  if (!parts) return value
  return (
    new Date(parts.wall - (parts.offset ?? 0) * minute)
      .toISOString()
      .slice(0, 19) +
    '.' +
    parts.fraction.padEnd(9, '0')
  )
}

function formatted(parts: Parts, fmt: string) {
  const offset = parts.offset ?? 0
  const date = new TZDateMini(
    parts.wall - offset * minute,
    offset ? offsetLabel(offset) : 'UTC',
  )
  return formatDate(date, fmt)
}

export function defaultDateValue(field: Field, now = new Date()) {
  const zone = zoneName(field)
  const fmt = pattern(field)
  const offset = zone ? tzOffset(zone, now) : 0
  const local = new Date(+now + offset * minute)
    .toISOString()
    .slice(0, settings(field).time ? 16 : 10)
  if (!offsetToken(fmt)) return local
  return formatted(
    { wall: wallTime(local)!, offset, seconds: false, fraction: '' },
    fmt,
  )
}

// Only deliberate zoned picker edits carry an offset choice. Preserve the wall
// time in the draft so the server can independently verify the browser's choice.
export function isClockEdit(
  value: unknown,
): value is { local: string; offset: number | null; timezone: string } {
  return (
    isRecord(value) &&
    typeof value.local === 'string' &&
    typeof value.timezone === 'string' &&
    (value.offset === null || Number.isInteger(value.offset))
  )
}

// Only the local save pipeline can mark an unchanged value. JSON input cannot
// forge a symbol, and this marker never crosses the API boundary.
const preserved = Symbol('preserved date')
export function preserveDate(raw: string | null) {
  return { [preserved]: true, raw }
}
export function isPreservedDate(
  value: unknown,
): value is ReturnType<typeof preserveDate> {
  return isRecord(value) && preserved in value
}

export function dateView(value: unknown, field: Field, stored = false) {
  const zone = zoneName(field)
  if (isClockEdit(value))
    return { local: value.local, offset: value.offset ?? undefined, zone }
  const parts =
    typeof value === 'string' && value
      ? partsOf(value, field, stored)
      : undefined
  if (!parts) return
  const display = projected(parts, zone)
  return {
    local: asLocal(display, !!settings(field).time),
    offset: display.offset,
    zone,
  }
}

// Only an explicit picker edit adopts the configured precision. Leave
// stored values and the server's lossless round-trip check alone.
export function editedClock(local: string, field: Field) {
  const { format } = settings(field)
  if (typeof format !== 'string' || !zoneName(field) || !iso.test(local))
    return local
  const parts: string[] = format.match(tokens) ?? []
  const digits = parts.find((part) => part.startsWith('S'))?.length ?? 0
  if (digits) return local.slice(0, 20 + Math.min(3, digits))
  return local.slice(0, parts.includes('s') ? 19 : 16)
}

export function editDate(
  local: string,
  field: Field,
  original?: number,
  previous?: unknown,
) {
  if (!local) return ''
  const zone = zoneName(field)
  if (zone) {
    local = editedClock(local, field)
    const choices = possibleOffsets(local, zone)
    return {
      local,
      timezone: zone,
      offset: choices.length === 1 ? choices[0] : null,
    }
  }
  // A legacy date-only picker can hide the clock in the stored format.
  // Changing the day should never zero those hidden components.
  if (
    !settings(field).time &&
    typeof previous === 'string' &&
    wallTime(local) !== undefined
  ) {
    const old = partsOf(previous, field)
    if (
      old &&
      iso.exec(previous)?.[2] &&
      (pattern(field).startsWith(clock) ||
        !storedParts(previous, pattern(field)))
    )
      return local + previous.slice(10)
    if (
      old &&
      pattern(field)
        .match(tokens)
        ?.some((token) => /^[hHkK]/.test(token))
    ) {
      const dayStart = Math.floor(old.wall / day) * day
      return formatted(
        { ...old, wall: wallTime(local)! + (old.wall - dayStart) },
        pattern(field),
      )
    }
  }
  const parts = isoParts(local)
  if (!parts) return local
  if (!offsetToken(pattern(field)))
    return original !== undefined && settings(field).time
      ? local + offsetLabel(original)
      : local
  return formatted({ ...parts, offset: original ?? 0 }, pattern(field))
}

function resolve(value: unknown, field: Field) {
  try {
    return resolveDate(value, field)
  } catch (error) {
    if (error instanceof RangeError)
      return { error: 'has an invalid date format' }
    throw error
  }
}

function resolveDate(value: unknown, field: Field) {
  const opts = settings(field)
  const zone = zoneName(field)
  const fmt = pattern(field)
  const edit = isClockEdit(value)
  const raw = edit ? value.local : value
  if (typeof raw !== 'string' || !raw) return
  const parts = edit ? isoParts(raw) : partsOf(raw, field)
  if (!parts) return
  const picker =
    !!iso.exec(raw) &&
    parts.offset === undefined &&
    (opts.time ? raw[10] === 'T' : raw.length === 10)
  if (edit && (!picker || !zone || value.timezone !== zone)) return
  if (zone && picker) {
    const choices = possibleOffsets(raw, zone)
    if (!choices.length) return { error: 'falls in a skipped hour in ' + zone }
    const offset = edit
      ? value.offset
      : choices.length === 1
        ? choices[0]
        : null
    if (offset === null)
      return { error: 'requires an offset for this repeated time in ' + zone }
    if (!choices.includes(offset))
      return { error: 'has an invalid offset for ' + zone }
    // With the implicit format a picker can still contain seconds from an
    // older timestamp. Changing its offset must keep that precision.
    const stored =
      !opts.format && parts.seconds
        ? raw + (offset === 0 ? 'Z' : offsetLabel(offset))
        : formatted({ ...parts, offset }, fmt)
    const back = partsOf(stored, field, true)
    if (
      !back ||
      back.wall !== parts.wall ||
      back.offset !== offset ||
      back.fraction.padEnd(9, '0') !== parts.fraction.padEnd(9, '0')
    )
      return { error: 'cannot be represented by the configured date format' }
    return { parts: { ...parts, offset }, stored }
  }
  if (!picker) {
    if (zone && parts.offset === undefined) return
    return { parts: projected(parts, zone), stored: raw }
  }
  if (fmt === dateInputFormat(field)) return { parts, stored: raw }
  // Don't round a floating source value to a shorter picker precision.
  if (!edit && parts.seconds && !offsetToken(fmt) && fmt.startsWith(clock))
    return { parts, stored: raw }
  return { parts, stored: formatted(parts, fmt) }
}

export function dateIssue(value: unknown, field: Field) {
  if (isPreservedDate(value)) return
  const invalid = 'must be a valid date'
  const result = resolve(value, field)
  if (!result) return invalid
  if (result.error) return result.error
  if (!result.parts) return invalid
  const { min, max, step, time } = settings(field)
  const wall = time
    ? result.parts.wall
    : Math.floor(result.parts.wall / day) * day
  const lo = typeof min === 'string' ? wallTime(min) : undefined
  const hi = typeof max === 'string' ? wallTime(max) : undefined
  if (lo !== undefined && wall < lo) return 'must be on or after ' + String(min)
  if (hi !== undefined && wall > hi)
    return 'must be on or before ' + String(max)
  if (typeof step === 'number' && step > 0) {
    const units = (wall - (lo ?? 0)) / (step * (time ? 1000 : day))
    if (Math.abs(units - Math.round(units)) > 1e-6)
      return 'does not match the configured step'
  }
}

export function transformDateValue(
  value: unknown,
  field: Field,
  direction: 'read' | 'write',
) {
  if (isPreservedDate(value)) return value.raw
  if (value == null || value === '') return value
  if (direction === 'read') {
    if (typeof value !== 'string') return value
    const parts = partsOf(value, field, true)
    if (!parts || parts.offset !== undefined) return value
    const local = asLocal(parts, !!settings(field).time)
    if (local === value && pattern(field) === dateInputFormat(field))
      return value
    // Keep the established picker-string representation when reversible.
    if (resolve(local, field)?.stored === value) return local
    return value
  }
  const result = resolve(value, field)
  if (!result?.stored)
    throw new Error(
      String(field.name) +
        ' ' +
        (result?.error ?? 'has an invalid date or date format'),
    )
  return result.stored
}

// An existing string can look exactly like a new picker submission. Only
// ambiguous values require a revision lookup on otherwise write-only saves.
export function needsDateSource(value: unknown, field: Field) {
  if (value === '' || value === null) return true
  if (typeof value !== 'string') return false
  if (resolve(value, field)?.stored !== value) return true
  const { min, max, step } = settings(field)
  return (
    (min != null || max != null || step != null) && !!dateIssue(value, field)
  )
}
