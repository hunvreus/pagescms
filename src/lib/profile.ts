export const PROFILE_IMAGE_MAX_BYTES = 48 * 1024
export const PROFILE_IMAGE_SIZE = 256
export interface ProfileUpdate {
  name: string
  image?: string | null
}

export function decodePicture(image: string) {
  const binary = atob(image.slice(image.indexOf(',') + 1))
  return Uint8Array.from(binary, (c) => c.charCodeAt(0))
}

export function pictureType(bytes: Uint8Array) {
  if ([137, 80, 78, 71, 13, 10, 26, 10].every((b, i) => bytes[i] === b))
    return 'image/png'
  if (bytes[0] === 255 && bytes[1] === 216 && bytes[2] === 255)
    return 'image/jpeg'
  const tag = (offset: number) =>
    String.fromCharCode(...bytes.subarray(offset, offset + 4))
  if (tag(0) === 'RIFF' && tag(8) === 'WEBP') return 'image/webp'
}

function validDimensions(bytes: Uint8Array, type: string) {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength)
  const fits = (width: number, height: number) =>
    width > 0 && width === height && width <= PROFILE_IMAGE_SIZE
  if (type === 'image/png')
    return (
      bytes.length >= 33 &&
      view.getUint32(12) === 0x49484452 &&
      fits(view.getUint32(16), view.getUint32(20))
    )
  if (bytes.length < 25 || view.getUint32(4, true) !== bytes.length - 8)
    return false
  // WebP can start with an extended canvas followed by alpha and a VP8 or VP8L frame.
  for (let i = 12; i + 8 <= bytes.length;) {
    const tag = String.fromCharCode(...bytes.subarray(i, i + 4))
    const size = view.getUint32(i + 4, true)
    const data = i + 8
    if (data + size > bytes.length) return false
    if (
      tag === 'VP8X' &&
      (size !== 10 ||
        bytes[data] & 2 ||
        !fits(
          (view.getUint32(data + 4, true) & 0xffffff) + 1,
          (view.getUint32(data + 6, true) >>> 8) + 1,
        ))
    )
      return false
    if (tag === 'VP8 ')
      return (
        size >= 10 &&
        bytes[data + 3] === 0x9d &&
        bytes[data + 4] === 1 &&
        bytes[data + 5] === 0x2a &&
        fits(
          view.getUint16(data + 6, true) & 0x3fff,
          view.getUint16(data + 8, true) & 0x3fff,
        )
      )
    if (tag === 'VP8L' && size >= 5 && bytes[data] === 0x2f) {
      const bits = view.getUint32(data + 1, true)
      return fits((bits & 0x3fff) + 1, ((bits >>> 14) & 0x3fff) + 1)
    }
    i = data + size + (size % 2)
  }
  return false
}

export function parseProfileRequest(input: unknown): ProfileUpdate {
  if (typeof input !== 'object' || input === null)
    throw new Error('Invalid profile update.')
  const value = input as Record<string, unknown>
  if (
    typeof value.name !== 'string' ||
    !value.name.trim() ||
    value.name.trim().length > 120
  )
    throw new Error('Name must contain between 1 and 120 characters.')
  const profile: ProfileUpdate = { name: value.name.trim() }
  if (value.image === undefined) return profile
  if (value.image === null) return { ...profile, image: null }
  if (
    typeof value.image !== 'string' ||
    value.image.length > Math.ceil(PROFILE_IMAGE_MAX_BYTES / 3) * 4 + 32
  )
    throw new Error('Choose a picture smaller than 48 KB.')
  const match = /^data:(image\/(?:png|webp));base64,[A-Za-z0-9+/]+={0,2}$/.exec(
    value.image,
  )
  if (!match) throw new Error('Invalid profile picture.')
  const bytes = decodePicture(value.image)
  if (
    bytes.length > PROFILE_IMAGE_MAX_BYTES ||
    pictureType(bytes) !== match[1] ||
    !validDimensions(bytes, match[1])
  )
    throw new Error('The picture could not be read.')
  return { ...profile, image: value.image }
}
