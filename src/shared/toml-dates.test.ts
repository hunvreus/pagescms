import { expect, it } from 'vitest'
import { parseContent, serializeContent } from './content-serialization'

it('ignores dates inside table names, keys, comments and strings', () => {
  const source = `[release-2026-05-12]
2026-05-12 = "2026-05-12"
at = [ # first
  2026-05-12T00:00:00.123456789Z,
  {inner = 2026-05-11}
]
[[events.launch-2026-05-12]]
title = "Hello"`
  const value = parseContent(source, { format: 'toml' })
  expect(value).toEqual({
    'release-2026-05-12': {
      '2026-05-12': '2026-05-12',
      at: ['2026-05-12T00:00:00.123456789Z', { inner: '2026-05-11' }],
    },
    events: { 'launch-2026-05-12': [{ title: 'Hello' }] },
  })
})
it('preserves native and string dates on reorder and refuses ambiguous type changes', () => {
  const options = {
    format: 'toml' as const,
    originalSource: 'dates = [2026-03-01, "2026-03-02"]',
  }
  expect(
    serializeContent({ dates: ['2026-03-02', '2026-03-01'] }, options),
  ).toContain('"2026-03-02", 2026-03-01')
  expect(() =>
    serializeContent({ dates: ['2026-03-03', '2026-03-02'] }, options),
  ).toThrow(/mixed TOML/)
})

it('writes seconds on edited native timestamps without changing untouched minute precision', () => {
  const options = {
    format: 'toml' as const,
    originalSource: 'at = 2026-01-01T10:00:00Z\nother = 2026-01-02T15:30Z',
  }
  const output = serializeContent(
    { at: '2026-01-01T10:30+00:00', other: '2026-01-02T15:30Z' },
    options,
  )
  expect(output).toContain('at = 2026-01-01T10:30:00+00:00')
  expect(parseContent(output, options)).toEqual({
    at: '2026-01-01T10:30:00+00:00',
    other: '2026-01-02T15:30Z',
  })
})
