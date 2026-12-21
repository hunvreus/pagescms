/** Presentation requests; providers choose how to deliver each named variant. */
export const mediaVariants = [
  'original',
  'thumbnail',
  'card',
  'field',
  'preview',
] as const
export type MediaVariant = (typeof mediaVariants)[number]

export const imagePresets = {
  thumbnail: { width: 64, height: 64 },
  field: { width: 224, height: 224 },
  card: { width: 384, height: 216 },
  preview: { width: 1440, height: null },
} as const satisfies Record<
  Exclude<MediaVariant, 'original'>,
  { width: number; height: number | null }
>

export function parseMediaVariant(value: unknown): MediaVariant {
  if (value === undefined || value === null) return 'original'
  if (
    typeof value !== 'string' ||
    !mediaVariants.includes(value as MediaVariant)
  )
    throw new Error('Invalid media variant')
  return value as MediaVariant
}
