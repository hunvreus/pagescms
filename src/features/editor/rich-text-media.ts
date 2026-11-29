import { mediaAssetUrl } from '#/lib/media-assets'
import { mediaInputPath, mediaOutputPath } from '#/lib/media-field-values'
import { rewriteMarkdownImages } from '#/lib/markdown-images'

import type { templateSyntax } from '#/components/ui/editor/preserve'
import type { FieldMediaSchema } from '#/lib/media-field-values'

export interface RichTextMediaContext {
  owner: string
  repo: string
  branch: string
  name: string
}

function isExternalPath(path: string) {
  return /^(?:https?:)?\/\//i.test(path) || path.startsWith('data:')
}

function previewPath(
  path: string,
  media: FieldMediaSchema,
  context: RichTextMediaContext,
) {
  if (!path) return path
  let decodedPath = path
  try {
    decodedPath = isExternalPath(path) ? path : decodeURIComponent(path)
  } catch {
    // Keep malformed URL escapes as literal filename characters.
  }
  const inputPath = mediaInputPath(decodedPath, media)
  if (isExternalPath(decodedPath) && inputPath === decodedPath) return path
  if (
    media.input &&
    inputPath !== media.input &&
    !inputPath.startsWith(`${media.input}/`)
  ) {
    return path
  }
  return mediaAssetUrl({ ...context, path: inputPath })
}

function persistedPath(
  path: string,
  media: FieldMediaSchema,
  context: RichTextMediaContext,
) {
  const prefix = mediaAssetUrl({ ...context, path: '' })
  if (!path.startsWith(prefix)) return path
  const encodedPath = path.slice(prefix.length)
  const inputPath = encodedPath
    .split('/')
    .map((part) => decodeURIComponent(part))
    .join('/')
  return mediaOutputPath(inputPath, media)
}

function transformImageSources(
  content: string,
  transform: (source: string) => string,
  decodedDestinations: boolean,
  syntax?: ReturnType<typeof templateSyntax>,
): string {
  if (syntax?.enabled) {
    return syntax.transformAround(content, (masked, marker) =>
      transformImageSources(
        masked,
        (source) =>
          marker && source.includes(marker) ? source : transform(source),
        decodedDestinations,
      ),
    )
  }
  const markdown = rewriteMarkdownImages(content, (source, wrapped) => {
    // Bare Markdown destinations cannot contain spaces or closing parentheses.
    const transformed = transform(source)
    if (wrapped)
      return decodedDestinations &&
        transformed !== source &&
        !isExternalPath(transformed)
        ? transformed.replace(/%/g, '%25')
        : transformed
    const destination =
      decodedDestinations && transformed !== source
        ? isExternalPath(transformed)
          ? encodeURI(decodeURI(transformed))
          : encodeURI(transformed)
        : transformed
    const encoded =
      transformed !== source
        ? destination.replace(
            /[()<>]/g,
            (character) =>
              `%${character.charCodeAt(0).toString(16).toUpperCase()}`,
          )
        : destination
    return encoded
  })
  return markdown.replace(
    /(<img\b[^>]*?\bsrc\s*=\s*)(["'])([^"']*)(\2)/gi,
    (_match, before: string, quote: string, source: string) =>
      `${before}${quote}${transform(source)}${quote}`,
  )
}

export function richTextValueForEditor(
  content: string,
  media: FieldMediaSchema | undefined,
  context: RichTextMediaContext | undefined,
  syntax?: ReturnType<typeof templateSyntax>,
) {
  if (!media || !context) return content
  return transformImageSources(
    content,
    (source) => previewPath(source, media, context),
    false,
    syntax,
  )
}

export function richTextValueForStorage(
  content: string,
  media: FieldMediaSchema | undefined,
  context: RichTextMediaContext | undefined,
  syntax?: ReturnType<typeof templateSyntax>,
) {
  if (!media || !context) return content
  return transformImageSources(
    content,
    (source) => persistedPath(source, media, context),
    true,
    syntax,
  )
}
