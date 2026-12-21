import { imagePresets } from '#/lib/media-variants'
import type { MediaDelivery } from './provider'

export type ImageTemplates = { resize?: string; cover?: string }

export function parseImageTemplates(
  env: Record<string, unknown>,
): ImageTemplates | undefined {
  function read(key: string, cover: boolean) {
    const template = typeof env[key] === 'string' ? env[key].trim() : ''
    if (!template) return
    const url = URL.parse(template)
    // Only substitute in the path or query of a fixed, deployment-owned host.
    const authority = template.match(/^https?:\/\/[^/?#]+/i)?.[0]
    if (
      !url ||
      !authority ||
      /[{}\\]/.test(authority) ||
      url.username ||
      url.password ||
      (url.protocol !== 'https:' &&
        !['localhost', '127.0.0.1', '[::1]'].includes(url.hostname)) ||
      template.includes('#') ||
      !/\{(url|rawUrl)\}/.test(template) ||
      /[{}]/.test(
        template.replace(
          cover ? /\{(width|height|url|rawUrl)\}/g : /\{(width|url|rawUrl)\}/g,
          '',
        ),
      )
    ) {
      throw new Error(`Invalid ${key} image URL template`)
    }
    return template
  }
  const resize = read('IMAGE_RESIZE_URL', false)
  const cover = read('IMAGE_COVER_URL', true)
  return resize || cover ? { resize, cover } : undefined
}

export function templateDelivery(templates: ImageTemplates): MediaDelivery {
  return {
    id: 'image-templates',
    fromDirectory: true,
    async resolve(origins, { variant } = { variant: 'original' }) {
      if (variant === 'original') return origins
      const { width, height } = imagePresets[variant]
      const template = (height && templates.cover) || templates.resize
      if (!template) return origins
      return origins.map((origin) => {
        if (!/\.(avif|jpe?g|png|webp)$/i.test(origin.path)) return origin
        const tokens: Record<string, string> = {
          width: String(width),
          height: String(height),
          url: encodeURIComponent(origin.url),
          rawUrl: origin.url,
        }
        return {
          ...origin,
          variant,
          url: template.replace(
            /\{(\w+)\}/g,
            (_, name: string) => tokens[name],
          ),
        }
      })
    },
  }
}
