import { describe, it, expect } from 'vitest'
import { parseImageTemplates, templateDelivery } from './image-templates'
import { parseMediaVariant } from '#/lib/media-variants'

const origin = {
  assetId: 'images/a.jpg',
  path: 'images/a.jpg',
  cacheKey: 'sha',
  expiresAt: '2026-12-20T01:30:00Z',
  url: 'https://raw.githubusercontent.com/o/r/rev/images/a%20b%23.jpg?token=one&x=two',
}
const resize = 'https://img.example/resize?w={width}&url={url}'
const cover = 'https://img.example/cover?w={width}&h={height}&url={url}'

describe('GitHub image delivery templates', () => {
  it.each([
    ['thumbnail', 64, 64],
    ['field', 224, 224],
    ['card', 384, 216],
    ['preview', 1440, null],
  ] as const)(
    'resolves %s, preserving the source and lease lifetime',
    async (variant, width, height) => {
      const [lease] = await templateDelivery({ resize, cover }).resolve(
        [origin],
        { variant: parseMediaVariant(variant) },
      )
      expect(lease).toEqual({
        ...origin,
        variant,
        url: `https://img.example/${height ? 'cover' : 'resize'}?w=${width}${height ? '&h=' + height : ''}&url=${encodeURIComponent(origin.url)}`,
      })
    },
  )
  it('uses width-only fallback and supports unescaped source paths', async () => {
    const [lease] = await templateDelivery({
      resize: 'https://img.example/w={width}/{rawUrl}',
    }).resolve([origin], { variant: 'card' })
    expect(lease.url).toEqual('https://img.example/w=384/' + origin.url)
  })
  it('keeps originals, non-raster files and uncropped previews with only a cover template', async () => {
    const provider = templateDelivery({ cover })
    for (const variant of ['original', 'preview'] as const)
      expect(await provider.resolve([origin], { variant })).toEqual([origin])
    for (const ext of ['svg', 'gif', 'pdf']) {
      const asset = { ...origin, path: 'images/doc.' + ext }
      expect(await provider.resolve([asset], { variant: 'thumbnail' })).toEqual(
        [asset],
      )
    }
  })
  it('requires a fixed HTTPS destination or local development host and known tokens', () => {
    expect(parseImageTemplates({})).toBeUndefined()
    expect(
      parseImageTemplates({ IMAGE_RESIZE_URL: resize, IMAGE_COVER_URL: cover }),
    ).toEqual({ resize, cover })
    for (const bad of [
      'https://{url}/image',
      'https://host/{unknown}/{url}',
      'https://host/{height}/{url}',
      'https://host/foo',
      'http://host/{url}',
      'https://user@host/{url}',
      'javascript:{url}',
      'https://host/#{url}',
    ]) {
      expect(() => parseImageTemplates({ IMAGE_RESIZE_URL: bad })).toThrow(
        'IMAGE_RESIZE_URL',
      )
    }
  })
})
