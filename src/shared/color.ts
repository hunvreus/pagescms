import {
  convertHslToRgb,
  convertHsvToRgb,
  convertLabToLch,
  convertLchToLab,
  convertOklabToRgb,
  convertRgbToHsl,
  convertRgbToHsv,
  convertRgbToOklab,
  parseHex,
  serializeHex,
  serializeHex8,
} from 'culori/fn'
import type { Rgb } from 'culori/fn'

export const colorFormats = [
  'hex',
  'rgb',
  'hsl',
  'hsv',
  'oklch',
  'oklab',
] as const
export type ColorFormat = (typeof colorFormats)[number]

export function isColorFormat(value: unknown): value is ColorFormat {
  return colorFormats.some((format) => format === value)
}

const axis = 0.4
const clampAxis = (value: number) => Math.max(-axis, Math.min(axis, value))

function channel(token: string, max: number, min = 0, percentScale?: number) {
  if (!/^[+-]?(?:\d*\.)?\d+%?$/.test(token)) return
  const percent = token.endsWith('%')
  if (percent && percentScale === undefined) return
  const value = percent
    ? (parseFloat(token) / 100) * percentScale!
    : Number(token)
  if (value >= min && value <= max) return value
}

function hue(token: string) {
  return channel(token.replace(/deg$/, ''), 360)
}

// Accept CSS space/slash and legacy comma forms, with the same grammar for HSV as HSL.
export function parseColor(
  value: unknown,
  allowAlpha: boolean,
  expected?: ColorFormat,
): Rgb | undefined {
  if (typeof value !== 'string' || value.length > 128) return
  if (value.startsWith('#')) {
    if (expected && expected !== 'hex') return
    if (value.length === 7 || (allowAlpha && value.length === 9))
      return parseHex(value)
    return
  }
  const match = /^(rgb|hsl|hsv|oklch|oklab)(a?)\(([^()]*)\)$/.exec(
    value.toLowerCase(),
  )
  if (!match) return
  const [, mode, suffix, body] = match
  if (expected && expected !== mode) return
  const comma = body.includes(',')
  if (mode.startsWith('ok') && (comma || suffix)) return
  const parts = body.split(comma ? ',' : '/').map((s) => s.trim())
  const channels = comma ? parts.slice(0, 3) : parts[0].split(/\s+/)
  if (channels.length !== 3 || parts.length > (comma ? 4 : 2)) return
  const opacity = parts.at(comma ? 3 : 1)
  if (opacity === undefined && suffix) return
  if (opacity !== undefined && !allowAlpha) return
  const alpha = opacity === undefined ? 1 : channel(opacity, 1, 0, 1)
  if (alpha === undefined) return
  const [x, y, z] = channels
  if (mode === 'rgb') {
    const [r, g, b] = channels.map((c) => channel(c, 255, 0, 255))
    if (r === undefined || g === undefined || b === undefined) return
    return { mode: 'rgb', r: r / 255, g: g / 255, b: b / 255, alpha }
  }
  if (mode === 'hsl' || mode === 'hsv') {
    const h = hue(x)
    const s = channel(y, 100, 0, 100)
    const v = channel(z, 100, 0, 100)
    if (
      h === undefined ||
      s === undefined ||
      v === undefined ||
      !y.endsWith('%') ||
      !z.endsWith('%')
    )
      return
    return mode === 'hsl'
      ? convertHslToRgb({ h, s: s / 100, l: v / 100, alpha })
      : convertHsvToRgb({ h, s: s / 100, v: v / 100, alpha })
  }
  const l = channel(x, 1, 0, 1)
  if (l === undefined) return
  // Chroma is the length of the (a, b) vector. At the corners of the
  // supported OKLab square it exceeds the 0.4 scale used for percentages.
  if (mode === 'oklch') {
    const c = channel(y, round(Math.hypot(axis, axis)), 0, axis)
    const h = hue(z)
    if (c === undefined || h === undefined) return
    const lab = convertLchToLab({ l, c, h, alpha })
    if (Math.abs(round(lab.a)) > axis || Math.abs(round(lab.b)) > axis) return
    // Rounding can admit an axis a few millionths past the boundary.
    // Normalize it before conversion so another rounding cannot push it out.
    return convertOklabToRgb({
      ...lab,
      a: clampAxis(lab.a),
      b: clampAxis(lab.b),
    })
  }
  const a = channel(y, axis, -axis, axis)
  const b = channel(z, axis, -axis, axis)
  if (a === undefined || b === undefined) return
  return convertOklabToRgb({ l, a, b, alpha })
}

function round(value: number) {
  return Number(value.toFixed(5))
}

export function formatColor(color: Rgb, format: ColorFormat): string {
  const translucent = color.alpha !== undefined && color.alpha < 1
  if (format === 'hex')
    return (
      translucent ? serializeHex8(color) : serializeHex(color)
    ).toUpperCase()
  const opacity = translucent ? ' / ' + round(color.alpha!) : ''
  const fn = (channels: string) => format + '(' + channels + opacity + ')'
  if (format === 'oklab' || format === 'oklch') {
    const lab = convertRgbToOklab(color)
    if (format === 'oklab')
      return fn([lab.l, lab.a, lab.b].map(round).join(' '))
    const { l, c, h } = convertLabToLch(lab, 'oklch')
    return fn([l, c, h ?? 0].map(round).join(' '))
  }
  // Display out-of-gamut colors in sRGB without modifying the source.
  const clamp = (v: number) => Math.min(1, Math.max(0, v))
  const rgb = { r: clamp(color.r), g: clamp(color.g), b: clamp(color.b) }
  if (format === 'rgb')
    return fn([rgb.r, rgb.g, rgb.b].map((c) => Math.round(c * 255)).join(' '))
  const result = format === 'hsl' ? convertRgbToHsl(rgb) : convertRgbToHsv(rgb)
  const last = result.mode === 'hsl' ? result.l : result.v
  return fn(
    round(result.h ?? 0) +
      ' ' +
      round(result.s * 100) +
      '% ' +
      round(last * 100) +
      '%',
  )
}
