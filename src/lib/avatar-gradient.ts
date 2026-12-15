type AvatarGradient = {
  backgroundImage: string
}

// Classy's synchronous avatar colors also work on self-hosted HTTP origins.
// SHA-1 only selects a hue. No identity is sent to an external avatar service.
export function getAvatarGradient(seed: string): AvatarGradient {
  const normalized = seed.trim().toLowerCase()
  const hue = hashHue(normalized)
  const secondHue = rotateHue(hue, 120)

  return {
    backgroundImage: `linear-gradient(135deg, ${hsl(hue, 95, 50)}, ${hsl(secondHue, 95, 50)})`,
  }
}

function hsl(hue: number, saturation: number, lightness: number) {
  return `hsl(${hue} ${saturation}% ${lightness}%)`
}

function rotateHue(hue: number, degrees: number) {
  return (hue + degrees) % 360
}

function hashHue(value: string) {
  const hash = sha1(value)
  return ((hash[0] << 8) | hash[1]) % 360
}

function sha1(value: string) {
  const bytes = new TextEncoder().encode(value)
  const bitLength = bytes.length * 8
  const paddedLength = ((bytes.length + 9 + 63) >> 6) << 6
  const padded = new Uint8Array(paddedLength)

  padded.set(bytes)
  padded[bytes.length] = 0x80

  const view = new DataView(padded.buffer)
  view.setUint32(paddedLength - 4, bitLength)

  let h0 = 0x67452301
  let h1 = 0xefcdab89
  let h2 = 0x98badcfe
  let h3 = 0x10325476
  let h4 = 0xc3d2e1f0
  const words = new Uint32Array(80)

  for (let offset = 0; offset < paddedLength; offset += 64) {
    for (let index = 0; index < 16; index++) {
      words[index] = view.getUint32(offset + index * 4)
    }

    for (let index = 16; index < 80; index++) {
      words[index] = rotateLeft(
        words[index - 3] ^
          words[index - 8] ^
          words[index - 14] ^
          words[index - 16],
        1,
      )
    }

    let a = h0
    let b = h1
    let c = h2
    let d = h3
    let e = h4

    for (let index = 0; index < 80; index++) {
      const [f, k] =
        index < 20
          ? [(b & c) | (~b & d), 0x5a827999]
          : index < 40
            ? [b ^ c ^ d, 0x6ed9eba1]
            : index < 60
              ? [(b & c) | (b & d) | (c & d), 0x8f1bbcdc]
              : [b ^ c ^ d, 0xca62c1d6]
      const temp = (rotateLeft(a, 5) + f + e + k + words[index]) | 0

      e = d
      d = c
      c = rotateLeft(b, 30)
      b = a
      a = temp
    }

    h0 = (h0 + a) | 0
    h1 = (h1 + b) | 0
    h2 = (h2 + c) | 0
    h3 = (h3 + d) | 0
    h4 = (h4 + e) | 0
  }

  return [h0, h1, h2, h3, h4].flatMap((word) => [
    (word >>> 24) & 0xff,
    (word >>> 16) & 0xff,
    (word >>> 8) & 0xff,
    word & 0xff,
  ])
}

function rotateLeft(value: number, bits: number) {
  return (value << bits) | (value >>> (32 - bits))
}
