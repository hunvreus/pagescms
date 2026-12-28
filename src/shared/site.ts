import { z } from 'zod'
import { isRecord } from './json'

const token = /\{(fields\.[\w.-]+|basename|filename|locale)\}/g
function validPath(value: string) {
  return (
    /^\/(?!\/)/.test(value) &&
    !/[\\?#\s{}]/.test(value.replace(token, 'x')) &&
    !value
      .split('/')
      .some((part) => /^\.{1,2}$/.test(part) || /%(?:2e|2f|5c)/i.test(part))
  )
}
export function siteBase(value: unknown, branch: string) {
  const raw = value
  if (typeof raw !== 'string') return
  const slug = branch
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '')
  if (raw.includes('{branch-slug}') && !slug) return
  const base = raw.replaceAll('{branch-slug}', slug)
  if (/[{}\\\s?#]/.test(base)) return
  let url: URL
  try {
    url = new URL(base)
  } catch {
    return
  }
  if (
    url.username ||
    url.password ||
    !(
      url.protocol === 'https:' ||
      (url.protocol === 'http:' &&
        ['localhost', '127.0.0.1', '[::1]'].includes(url.hostname))
    )
  )
    return
  return url.href.replace(/\/+$/, '')
}
const base = z
  .string()
  .refine(
    (value) => !!siteBase(value, 'main'),
    'Use an HTTPS site URL or local development URL.',
  )
const siteDestination = z.strictObject({
  url: base,
  environment: z.string().trim().min(1).optional(),
})
export const SiteSettings = z.union([
  siteDestination,
  z.strictObject({
    branches: z
      .record(z.string().min(1), siteDestination)
      .refine(
        (branches) => Object.keys(branches).length > 0,
        'Specify at least one branch.',
      ),
  }),
])
export function siteTarget(
  settings: z.infer<typeof SiteSettings> | undefined,
  branch: string,
) {
  if (!settings) return
  if (
    'branches' in settings &&
    !Object.hasOwn(settings.branches, branch) &&
    !Object.hasOwn(settings.branches, '*')
  )
    return
  const target =
    'branches' in settings
      ? settings.branches[
          Object.hasOwn(settings.branches, branch) ? branch : '*'
        ]
      : settings

  const url = siteBase(target.url, branch)
  if (url) return { url, environment: target.environment }
}
export const SitePage = z.strictObject({
  path: z
    .string()
    .refine(
      validPath,
      'Use a site path beginning with / and supported placeholders.',
    ),
  menu: z.boolean().optional(),
  template: z
    .string()
    .refine(
      (v) => validPath(v) && !v.includes('{'),
      'Use a fixed page path for the preview template.',
    )
    .optional(),
})
const selector = z.string().trim().min(1).max(512)
const binding = z.strictObject({
  target: selector,
  bind: z.enum(['text', 'html', 'src', 'href']).optional(),
})
export const SiteBinding = z.union([selector, binding, z.array(binding).min(1)])

export function sitePath(
  pattern: string,
  file: string,
  fields: unknown,
  locale?: string,
) {
  if (!validPath(pattern)) return
  const filename = file.split('/').at(-1) ?? ''
  const path = pattern.replace(token, (_, name: string) => {
    let value: unknown
    if (name === 'filename') value = filename
    else if (name === 'basename') value = filename.replace(/\.[^.]+$/, '')
    else if (name === 'locale') value = locale
    else
      value = name
        .split('.')
        .slice(1)
        .reduce<unknown>(
          (object, key) =>
            isRecord(object) && Object.hasOwn(object, key)
              ? object[key]
              : undefined,
          fields,
        )
    if (
      (typeof value !== 'number' && typeof value !== 'string') ||
      !String(value).trim() ||
      /[/\\]|^\.{1,2}$/.test(String(value)) ||
      /[\uD800-\uDFFF]/u.test(String(value))
    ) {
      return '{missing}'
    }
    return encodeURIComponent(String(value))
  })
  return validPath(path) ? path : undefined
}
