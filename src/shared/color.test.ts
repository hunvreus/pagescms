import { expect, it } from 'vitest'
import { colorFormats, formatColor, parseColor } from './color'

it.each(colorFormats)(
  'round-trips opaque and translucent colors through %s',
  (format) => {
    for (const sample of [
      '#000000',
      '#FFFFFF',
      '#0000FF',
      '#FF0000',
      '#10B981',
      '#00FF00',
      '#8352DC80',
      '#F47D4200',
    ]) {
      const stored = formatColor(parseColor(sample, true)!, format)
      const color = parseColor(stored, true, format)
      expect(color, stored).toBeDefined()
      expect(formatColor(color!, 'hex')).toBe(sample)
      if (sample.length === 9)
        expect(parseColor(stored, false, format)).toBeUndefined()
    }
  },
)

it.each([
  ['rgb(255, 0, 0)', '#FF0000'],
  ['rgba(100%, 0%, 0%, .5)', '#FF000080'],
  ['hsl(120deg 100% 50%)', '#00FF00'],
  ['hsva(240, 100%, 100%, 0.5)', '#0000FF80'],
  ['oklab(0.62796 0.22486 0.12585)', '#FF0000'],
  ['oklch(62.796% .25768 29.234 / 50%)', '#FF000080'],
])('converts %s to %s', (input, hex) => {
  expect(formatColor(parseColor(input, true)!, 'hex')).toBe(hex)
})
it.each([
  'rgb(256 0 0)',
  'rgba(1 2 3)',
  'hsv(100 500% 0%)',
  'oklab(1 0 0 / 1.01)',
  'hsl(0 1 1)',
  'rgb(10,0,0,0.2,5)',
  'oklch(50% -1 30)',
  'color(display-p3 1 0 0)',
  'rgb(0 0 0) url(test)',
])('rejects %s', (value) => {
  expect(parseColor(value, true)).toBeUndefined()
})

it.each([
  'oklab(0.6 0.35 0.35)',
  'oklab(0.7 -0.4 0.4 / 0.3)',
  'oklab(0.4 0.4 -0.4)',
  'oklch(0.6 0.4 90)',
  'oklch(0.5 0.400005 0)',
  'oklch(0.5 0.4000150 0.49565)',
])('accepts converted presets across every storage format: %s', (preset) => {
  const color = parseColor(preset, true)!
  for (const format of colorFormats) {
    const stored = formatColor(color, format)
    const parsed = parseColor(stored, true, format)
    expect(parsed, stored).toBeDefined()
    if (format === 'oklch' || format === 'oklab')
      expect(formatColor(parsed!, 'oklab')).toBe(formatColor(color, 'oklab'))
  }
})
