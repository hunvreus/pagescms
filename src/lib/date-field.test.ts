import {
  dateView,
  dateIssue,
  editDate,
  editedClock,
  defaultDateValue,
  transformDateValue,
  dateSortKey,
  possibleOffsets,
  timezoneIssue,
} from './date-field'
import { describe, it, expect } from 'vitest'
import { preserveEntryDates } from './entry-dates'
import { transformContentFields } from './content-field-values'

const stamp = {
  name: 'at',
  type: 'date',
  options: { time: true, format: "yyyy-MM-dd'T'HH:mm:ssXXX" },
}
describe('lossless date edits', () => {
  it.each([
    '2026-10-25T02:30:45+02:00',
    '2026-10-25T02:30:45+01:00',
    '2026-01-01T00:00:00+00:00',
    '2026-03-29T02:30:01.123456789Z',
  ])('preserves %s', (at) => {
    const read = transformContentFields([stamp], { at }, 'read')
    expect(transformContentFields([stamp], read, 'write')).toEqual({ at })
  })
  it('does not create missing dates or replace nulls on read', () => {
    const cases: { at?: string | null }[] = [{}, { at: null }, { at: '' }]
    for (const item of cases)
      expect(transformContentFields([stamp], item, 'read')).toEqual(item)
  })
})

const paris = {
  ...stamp,
  options: { ...stamp.options, timezone: 'Europe/Paris' },
}
const write = (v: unknown, f: Record<string, unknown> = paris) =>
  transformDateValue(v, f, 'write')
describe('zoned editor', () => {
  it('uses configured precision only for deliberate clock and offset edits', () => {
    const local = '2026-10-25T02:30:45.123456789'
    expect(
      editedClock(local, { options: { time: true, timezone: 'Europe/Paris' } }),
    ).toBe(local)
    expect(
      write({
        local: editedClock(local, paris),
        timezone: 'Europe/Paris',
        offset: 60,
      }),
    ).toBe('2026-10-25T02:30:45+01:00')
    expect(write(editDate('2026-10-25T03:30:45.123', paris))).toBe(
      '2026-10-25T03:30:45+01:00',
    )
    const minuteField = {
      options: { ...paris.options, format: "yyyy-MM-dd'T'HH:mmXXX" },
    }
    expect(
      write(editDate('2026-10-25T03:30:45', minuteField), minuteField),
    ).toBe('2026-10-25T03:30+01:00')
  })
  it.each([
    ['2026-01-16T09:00', '2026-01-16T09:00:00+01:00'],
    ['2026-07-16T09:00', '2026-07-16T09:00:00+02:00'],
  ])('writes Paris time %s', (local, stored) => {
    const edit = editDate(local, paris)
    expect(dateIssue(edit, paris)).toBeUndefined()
    expect(write(edit)).toBe(stored)
    expect(write(local)).toBe(stored)
    expect(write(stored)).toBe(stored)
  })
  it('projects an instant consistently, including across midnight', () => {
    const source = '2026-01-01T23:30:14Z'
    expect(dateView(source, paris)?.local).toBe('2026-01-02T00:30:14')
    expect(write(source)).toBe(source)
    expect(dateView(source, stamp)?.local).toBe('2026-01-01T23:30:14')
  })
  it('rejects gaps and mismatched offsets on the server', () => {
    const at = '2026-03-29T02:30'
    expect(() => write(editDate(at, paris))).toThrow(/skipped/)
    expect(() => write(at)).toThrow(/skipped/)
    expect(() =>
      write({
        local: '2026-01-16T09:00',
        timezone: 'Europe/Paris',
        offset: 120,
      }),
    ).toThrow(/invalid offset/)
    expect(() =>
      write({
        local: '2026-01-16T09:00',
        timezone: 'America/Chicago',
        offset: 60,
      }),
    ).toThrow()
  })
  it('requires disambiguation in the fold and keeps instants distinct', () => {
    const local = '2026-10-25T02:30'
    expect(() => write(editDate(local, paris))).toThrow(/repeated/)
    const first = write({
      local,
      timezone: 'Europe/Paris',
      offset: 120,
    }) as string
    const second = write({
      local,
      timezone: 'Europe/Paris',
      offset: 60,
    }) as string
    expect(Date.parse(second) - Date.parse(first)).toBe(3600000)
    expect(dateSortKey(first, paris) < dateSortKey(second, paris)).toBe(true)
  })
  it.each([
    ['Australia/Lord_Howe', '2026-04-05T01:40', [660, 630]],
    ['Australia/Lord_Howe', '2026-10-04T02:15', []],
    ['Asia/Kathmandu', '2026-07-11T01:30', [345]],
    ['America/New_York', '2026-11-01T01:30', [-240, -300]],
    ['America/New_York', '2026-03-08T02:30', []],
    ['Pacific/Apia', '2011-12-30T12:00', []],
    ['UTC', '2024-02-29T23:59', [0]],
  ])('%s %s', (zone, local, offsets) =>
    expect(possibleOffsets(local, zone)).toEqual(offsets),
  )
  it('determines defaults from the creation instant even during a fold', () => {
    expect(defaultDateValue(paris, new Date('2026-10-25T00:30Z'))).toBe(
      '2026-10-25T02:30:00+02:00',
    )
    expect(defaultDateValue(paris, new Date('2026-10-25T01:30Z'))).toBe(
      '2026-10-25T02:30:00+01:00',
    )
  })
  it('supports non-ISO storage and fixed offsets', () => {
    const field = {
      ...stamp,
      options: { time: true, format: 'dd/MM/yyyy HH:mm:ss xxx' },
    }
    const source = '02/10/2026 14:35:12 -03:30'
    expect(dateView(source, field)).toMatchObject({
      local: '2026-10-02T14:35:12',
      offset: -210,
    })
    expect(write(editDate('2026-04-01T11:11', field, -210), field)).toBe(
      '01/04/2026 11:11:00 -03:30',
    )
  })
  it('supports skipped floating clocks and dates without inferring a zone', () => {
    const local = '2026-03-29T02:30'
    expect(write(local, { options: { time: true } })).toBe(local)
    expect(write('2011-12-30', {})).toBe('2011-12-30')
  })
  it('honors min, max and step', () => {
    const field = {
      options: {
        ...paris.options,
        min: '2026-04-19T12:00',
        max: '2026-04-19T17:00',
        step: 900,
      },
    }
    for (const time of ['11:45', '12:01', '17:15'])
      expect(dateIssue('2026-04-19T' + time, field)).toBeTruthy()
    expect(dateIssue('2026-04-19T12:15', field)).toBeUndefined()
  })
  it.each([
    '2026-02-29T10:00',
    '2026-05-12T25:30',
    '2026-05-12T09:59:60',
    '2026-05-12T10:00:00+99:00',
  ])('rejects invalid %s', (v) => expect(dateIssue(v, paris)).toBeTruthy())
  it.each([
    { timezone: 'UTC' },
    { time: true, timezone: 'Mars' },
    { time: true, timezone: 'Europe/Paris', format: "yyyy-MM-dd HH:mm 'XXX'" },
  ])('rejects invalid config %j', (options) =>
    expect(timezoneIssue(options)).toBeTruthy(),
  )
})

it('does not attach an offset to existing wall clocks after a timezone is configured', () => {
  for (const original of [
    '2026-03-29T02:30',
    '2026-10-25T02:30',
    '2026-06-01T13:04:10.123456789',
  ]) {
    const read = transformDateValue(original, paris, 'read')
    expect(read).toBe(original)
    const content = preserveEntryDates(
      { fields: [paris] },
      { at: original },
      { at: original },
      true,
    )
    const preserved = Object.values(content)[0]
    expect(write(preserved)).toBe(original)
    expect(dateIssue(preserved, paris)).toBeUndefined()
  }
})
it('preserves seconds, fractions and date-only fields with hidden time components', () => {
  for (const original of [
    '2026-03-29T02:30:13.123456789',
    '2026-03-29T02:30:13+05:45',
    '2026-03-29T02:30:13Z',
  ]) {
    for (const field of [
      { options: { time: true } },
      { options: { format: "yyyy-MM-dd'T'HH:mm:ssXXX" } },
    ]) {
      expect(write(transformDateValue(original, field, 'read'), field)).toBe(
        original,
      )
    }
  }
})
it('keeps root lists, copies and reordered dates independent after draft serialization', () => {
  const records = [
    { at: '2026-10-25T02:30:15+02:00' },
    { at: '2026-10-25T02:30:15+01:00' },
  ]
  const draft = structuredClone(
    transformContentFields([paris], records, 'read'),
  )
  if (!Array.isArray(draft)) throw Error('Expected root list')
  const next = [draft[1], draft[0], draft[0]]
  expect(transformContentFields([paris], next, 'write')).toEqual([
    records[1],
    records[0],
    records[0],
  ])
})

it('changes the day without erasing a time hidden by the original issue configuration', () => {
  const field = { options: { format: "yyyy-MM-dd'T'HH:mm:ssXXX" } }
  const original = '2026-10-25T02:30:45.123456789+01:00'
  expect(write(editDate('2026-10-26', field, 60, original), field)).toBe(
    '2026-10-26T02:30:45.123456789+01:00',
  )
})
it('preserves a fixed offset on an edit even without a format', () => {
  const field = { options: { time: true } }
  expect(write(editDate('2026-06-01T09:15', field, 345), field)).toBe(
    '2026-06-01T09:15+05:45',
  )
})

it('rejects a lossy clock format and accepts a clock with AM/PM', () => {
  const options = {
    time: true,
    timezone: 'Europe/Paris',
    format: 'yyyy-MM-dd hh:mm XXX',
  }
  expect(timezoneIssue(options)).toBeTruthy()
  expect(
    timezoneIssue({ ...options, format: 'yyyy-MM-dd hh:mm a XXX' }),
  ).toBeUndefined()
  const field = { options }
  expect(() => write(editDate('2026-01-03T21:24', field), field)).toThrow(
    /format/,
  )
})
it('compares hidden time components at calendar-day precision', () => {
  const field = {
    options: { format: stamp.options.format, max: '2026-10-25', step: 1 },
  }
  expect(dateIssue('2026-10-25T02:30:45+01:00', field)).toBeUndefined()
  expect(dateIssue('2026-10-26T02:30:45+01:00', field)).toMatch(/before/)
})
it('uses the configured date order for stored offsets in both views', () => {
  const field = {
    options: { ...paris.options, format: "yyyy-dd-MM'T'HH:mm:ssXXX" },
  }
  const raw = '2026-05-12T09:30:00+01:00'
  expect(dateView(raw, field)?.local).toBe('2026-12-05T09:30:00')
  expect(dateView(raw, field)).toEqual(dateView(raw, field, true))
  expect(write(editDate('2026-05-12T09:30', field), field)).toBe(
    '2026-12-05T09:30:00+02:00',
  )
})

it('retains seconds when changing an offset with implicit zoned storage', () => {
  const field = { options: { time: true, timezone: 'Europe/Paris' } }
  expect(
    write(
      { local: '2026-10-25T02:30:45', timezone: 'Europe/Paris', offset: 60 },
      field,
    ),
  ).toBe('2026-10-25T02:30:45+01:00')
})

it('interprets a custom hidden clock consistently on display and edit', () => {
  const field = { options: { format: 'yyyy-dd-MM HH:mm' } }
  const raw = '2026-05-12 09:30'
  expect(dateView(raw, field)?.local).toBe('2026-12-05')
  expect(dateView(raw, field)).toEqual(dateView(raw, field, true))
  expect(write(editDate('2026-12-06', field, undefined, raw), field)).toBe(
    '2026-06-12 09:30',
  )
})
