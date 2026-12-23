import type { EmbedOptions } from './embeds'
import { it, expect } from 'vitest'
import { embedUrl, EmbedsSchema } from './embeds'

const config: EmbedOptions = {
  providers: ['youtube', 'vimeo', 'spotify'],
  domains: ['maps.example.org'],
}
it('only enables explicit providers and exact hosts', () => {
  for (const bad of [
    true,
    { autoLoad: 'false' },
    { providers: ['other'] },
    { domains: ['*.example.org'] },
    { domains: ['https://example.org'] },
    { domains: ['example.org:123'] },
  ])
    expect(EmbedsSchema.safeParse(bad).success).toBe(false)
  for (const bad of [
    'http://maps.example.org',
    'https://maps.example.org.evil.org',
    'https://maps.example.org@evil.org',
    'https://sub.maps.example.org',
    'https://maps.example.org:444',
    'https://evil.org@maps.example.org',
    'javascript:alert(1)',
    'https://player.vimeo.com/video/123?h=bad%26extra',
    'https://youtube.com/channel/foo',
    'https://youtu.be/aqz-KE-bpKQ/extra',
  ])
    expect(embedUrl(bad, config)).toBeUndefined()
  expect(embedUrl('https://MAPS.example.org/path?x=1', config)?.src).toBe(
    'https://maps.example.org/path?x=1',
  )
  expect(embedUrl('https://youtu.be/aqz-KE-bpKQ', {})).toBeUndefined()
})
it('converts public links and recognizes the canonical result', () => {
  for (const [input, output] of [
    [
      'www.youtube.com/watch?v=aqz-KE-bpKQ&t=20s',
      'www.youtube-nocookie.com/embed/aqz-KE-bpKQ?start=20',
    ],
    [
      'youtu.be/aqz-KE-bpKQ/?si=tracking',
      'www.youtube-nocookie.com/embed/aqz-KE-bpKQ',
    ],
    [
      'youtu.be/aqz-KE-bpKQ?t=1m30s',
      'www.youtube-nocookie.com/embed/aqz-KE-bpKQ?start=90',
    ],
    [
      'open.spotify.com/intl-fr/track/1234567890123456789012',
      'open.spotify.com/embed/track/1234567890123456789012',
    ],
    ['vimeo.com/1234', 'player.vimeo.com/video/1234'],
    ['vimeo.com/1234/a12bc34de5', 'player.vimeo.com/video/1234?h=a12bc34de5'],
    [
      'open.spotify.com/track/1234567890123456789012',
      'open.spotify.com/embed/track/1234567890123456789012',
    ],
  ])
    for (const value of [input, output])
      expect(embedUrl('https://' + value, config)?.src).toBe(
        'https://' + output,
      )
})

it('uses provider permissions only on the official OpenStreetMap embed endpoint', () => {
  const src = 'https://www.openstreetmap.org/export/embed.html?bbox=2,48,3,49'
  const options: EmbedOptions = { providers: ['openstreetmap'] }
  expect(embedUrl(src, options)).toEqual({ title: 'OpenStreetMap', src })
  expect(embedUrl(src, { domains: ['www.openstreetmap.org'] })?.custom).toBe(
    true,
  )
  expect(
    embedUrl('https://www.openstreetmap.org/user', options),
  ).toBeUndefined()
  expect(
    embedUrl(src.replace('.org/', '.org.example.org/'), options),
  ).toBeUndefined()
})
