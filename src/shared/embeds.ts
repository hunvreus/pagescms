import { z } from 'zod'

const providers = ['youtube', 'vimeo', 'spotify', 'openstreetmap'] as const
export const providerNames = {
  youtube: 'YouTube',
  vimeo: 'Vimeo',
  spotify: 'Spotify',
  openstreetmap: 'OpenStreetMap',
}
const hostname = z
  .string()
  .max(253)
  .regex(/^(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z]{2,63}$/i)
export const EmbedsSchema = z.union([
  z.literal(false),
  z
    .object({
      providers: z.array(z.enum(providers)).optional(),
      autoLoad: z.boolean().optional(),
      domains: z.array(hostname).optional(),
    })
    .strict(),
])
export type EmbedOptions = Exclude<z.infer<typeof EmbedsSchema>, false>

function youtubeStart(value: string | null) {
  const parts = value?.match(/^(?:(\d{1,3})h)?(?:(\d{1,5})m)?(?:(\d{1,7})s?)?$/)
  if (!parts) return
  const seconds =
    Number(parts[1] || 0) * 3600 +
    Number(parts[2] || 0) * 60 +
    Number(parts[3] || 0)
  return seconds <= 9999999 ? seconds : undefined
}

export function embedUrl(input: string, options: EmbedOptions) {
  if (!/^https:\/\//i.test(input) || /[\s<>"\\]/.test(input)) return
  let url: URL
  try {
    url = new URL(input)
  } catch {
    return
  }
  if (url.username || url.password || url.port) return
  const host = url.hostname
  const path = url.pathname
  const has = (name: (typeof providers)[number]) =>
    options.providers?.includes(name)
  if (
    has('youtube') &&
    [
      'www.youtube.com',
      'youtube.com',
      'm.youtube.com',
      'youtu.be',
      'www.youtube-nocookie.com',
    ].includes(host)
  ) {
    const id =
      host === 'youtu.be'
        ? path.slice(1).replace(/\/$/, '')
        : path === '/watch'
          ? url.searchParams.get('v')
          : path.match(/^\/(?:embed|shorts|live)\/([\w-]+)\/?$/)?.[1]
    if (!id || !/^[-\w]{11}$/.test(id)) return
    const start = url.searchParams.get('start') ?? url.searchParams.get('t')
    const seconds = youtubeStart(start)
    return {
      title: providerNames.youtube,
      src:
        'https://www.youtube-nocookie.com/embed/' +
        id +
        (seconds ? '?start=' + seconds : ''),
    }
  }
  if (
    has('vimeo') &&
    ['vimeo.com', 'www.vimeo.com', 'player.vimeo.com'].includes(host)
  ) {
    const match = path.match(/^\/(?:video\/)?(\d+)(?:\/([a-zA-Z0-9]+))?\/?$/)
    if (!match) return
    const hash = match.at(2) ?? url.searchParams.get('h')
    if (hash !== null && !/^[a-zA-Z0-9]+$/.test(hash)) return
    return {
      title: providerNames.vimeo,
      src:
        'https://player.vimeo.com/video/' +
        match[1] +
        (hash ? '?h=' + hash : ''),
    }
  }
  if (has('spotify') && host === 'open.spotify.com') {
    const id = path.match(
      /^\/(?:intl-[a-z]{2}\/)?(?:embed\/)?((?:track|album|playlist|episode|show|artist)\/[a-zA-Z0-9]{22})\/?$/,
    )?.[1]
    if (!id) return
    return {
      title: providerNames.spotify,
      src: 'https://open.spotify.com/embed/' + id,
    }
  }
  // The official map needs its own origin to send a valid tile referrer.
  if (
    has('openstreetmap') &&
    host === 'www.openstreetmap.org' &&
    path === '/export/embed.html'
  )
    return { title: providerNames.openstreetmap, src: url.href }
  if (options.domains?.some((d) => d.toLowerCase() === host))
    return { title: host, src: url.href, custom: true }
  return
}
