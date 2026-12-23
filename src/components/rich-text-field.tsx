import { EmbedsSchema } from '#/shared/embeds'
import { useUploadConflictDialog } from '#/features/media/upload-conflict-dialog'
import { useLingui as useUiMessages } from '@lingui/react/macro'
import { bindMediaImage } from '#/features/media/media-delivery'
import { useQueryClient } from '@tanstack/react-query'
import { authenticationQueryOptions } from '#/client/queries/session'
import { useEffect, useMemo, useRef, useState } from 'react'

import { Textarea } from '#/components/ui/textarea'
import { templateSyntax } from '#/components/ui/editor/preserve'
import { frameClipboard } from '#/components/ui/editor/frame'
import { Editor } from '#/components/ui/editor'
import {
  richTextValueForEditor,
  richTextValueForStorage,
} from '#/features/editor/rich-text-media'
import { MediaPickerDialog } from '#/features/media/media-picker-dialog'
import {
  MEDIA_UPLOAD_LIMIT,
  MediaUploadError,
  uploadMediaFiles,
} from '#/features/media/media-upload'
import { mediaAssetUrl } from '#/lib/media-assets'
import { parseUploadRename } from '#/lib/media-upload-name'
import {
  allowedMediaFieldMaxSize,
  allowedRichTextImageExtensions,
  resolveFieldMedia,
} from '#/lib/media-field-values'

import type { ReferenceContext } from '#/components/structured-content-field'
import type {
  PreserveRule,
  EditorSnippet,
  MarkdownHtmlPolicy,
  ImagePickerResult,
  ImageBatchUploadHandler,
} from '#/components/ui/editor'
import type { JsonObject, JsonValue } from '#/shared/json'

function fieldOptions(field: JsonObject) {
  return typeof field.options === 'object' &&
    field.options !== null &&
    !Array.isArray(field.options)
    ? field.options
    : {}
}

function htmlPolicy(
  value: JsonValue | undefined,
): MarkdownHtmlPolicy | undefined {
  if (!value || typeof value !== 'object' || Array.isArray(value))
    return undefined
  const policy: MarkdownHtmlPolicy = {}
  for (const key of ['keep', 'strip', 'drop', 'attributes'] as const) {
    const entries = value[key]
    if (Array.isArray(entries))
      policy[key] = entries.filter(
        (entry): entry is string => typeof entry === 'string',
      )
  }
  const embeds = EmbedsSchema.safeParse(value.embeds)
  if (embeds.success && embeds.data) policy.embeds = embeds.data
  return policy
}

function editorSnippets(value: JsonValue | undefined): EditorSnippet[] {
  if (!Array.isArray(value)) return []
  return value.flatMap((entry) => {
    if (
      !entry ||
      typeof entry !== 'object' ||
      Array.isArray(entry) ||
      typeof entry.label !== 'string' ||
      typeof entry.source !== 'string'
    )
      return []
    return [
      {
        label: entry.label,
        source: entry.source,
        ...(entry.format === 'html' || entry.format === 'markdown'
          ? { format: entry.format }
          : {}),
      },
    ]
  })
}

export default function RichTextField({
  field,
  schemaPath,
  id,
  label,
  value,
  disabled,
  mode,
  referenceContext,
  onChange,
  onPendingUploadsChange,
}: {
  field: JsonObject
  schemaPath?: string[]
  id: string
  label: string
  value: JsonValue | undefined
  disabled: boolean
  mode: 'editor' | 'source'
  referenceContext?: ReferenceContext
  onChange: (value: JsonValue | undefined) => void
  onPendingUploadsChange: (count: number) => void
}) {
  const { t: _t } = useUiMessages()

  const conflict = useUploadConflictDialog()
  const queryClient = useQueryClient()
  const mounted = useRef(false)
  const options = fieldOptions(field)
  const preserve = useMemo(() => {
    if (!Array.isArray(options.preserve)) return undefined
    return options.preserve.flatMap((rule): PreserveRule[] => {
      if (rule === 'hugo-shortcodes') return [rule]
      if (
        rule &&
        typeof rule === 'object' &&
        !Array.isArray(rule) &&
        typeof rule.start === 'string' &&
        typeof rule.end === 'string'
      )
        return [{ start: rule.start, end: rule.end }]
      return []
    })
  }, [options.preserve])
  const syntax = useMemo(() => templateSyntax(preserve), [preserve])
  const markdownHtml = useMemo(() => htmlPolicy(options.html), [options.html])
  const format = options.format === 'html' ? 'html' : 'markdown'
  const source = typeof value === 'string' ? value : ''
  const media = resolveFieldMedia(field, referenceContext?.media ?? [])
  const mediaContext =
    media && referenceContext
      ? { ...referenceContext, name: media.name }
      : undefined
  const pickerPath = media
    ? typeof options.path === 'string' &&
      (!media.input ||
        options.path === media.input ||
        options.path.startsWith(`${media.input}/`))
      ? options.path
      : media.input
    : ''
  const pickerExtensions = media
    ? allowedRichTextImageExtensions(field, media)
    : undefined
  const pickerMaxSize = allowedMediaFieldMaxSize(field, media)
  const fieldTarget =
    referenceContext?.name && schemaPath?.length
      ? { content: referenceContext.name, path: schemaPath }
      : undefined
  const canUseImages = !media || Boolean(pickerExtensions?.length)
  const [clipboard] = useState(frameClipboard)
  const [pickerOpen, setPickerOpen] = useState(false)
  const pickerResolver = useRef<
    ((result: ImagePickerResult | null) => void) | null
  >(null)

  useEffect(() => {
    mounted.current = true
    return () => {
      mounted.current = false
      pickerResolver.current?.(null)
    }
  }, [])

  const editorValue = richTextValueForEditor(
    source,
    media,
    mediaContext,
    syntax,
  )

  const uploadImages: ImageBatchUploadHandler = async (
    files,
    { editor, settle },
  ) => {
    if (!mediaContext || !pickerExtensions?.length) return
    const account = queryClient.getQueryData(
      authenticationQueryOptions().queryKey,
    )?.user?.id
    if (!account) return
    const isActive = () =>
      mounted.current &&
      !editor.isDestroyed &&
      queryClient.getQueryData(authenticationQueryOptions().queryKey)?.user
        ?.id === account
    try {
      await uploadMediaFiles({
        resolveConflict: conflict.resolveConflict,
        queryClient,
        isActive,
        rename: parseUploadRename(options.rename),
        coordinates: {
          owner: mediaContext.owner,
          repo: mediaContext.repo,
          branch: mediaContext.branch,
          name: mediaContext.name,
        },
        extensions: pickerExtensions,
        maxsize: pickerMaxSize,
        field: fieldTarget,
        files,
        path: pickerPath,
        onSkipped: (index) => settle(index, null),
        onFailed: (_file, index, reason) => settle(index, new Error(reason)),
        onUploaded: ({ path }, file, index) =>
          settle(index, {
            src: mediaAssetUrl({ ...mediaContext, path }),
            alt: file.name,
            // bindImage resolves the current preview for this stable media reference.
            previewSrc: null,
          }),
      })
    } catch (error) {
      // The uploader reports each failed file before it summarizes the batch.
      if (!(error instanceof MediaUploadError)) throw error
    }
  }

  function requestImage() {
    if (!media || !mediaContext) return null
    pickerResolver.current?.(null)
    setPickerOpen(true)
    return new Promise<ImagePickerResult | null>((resolve) => {
      pickerResolver.current = resolve
    })
  }

  function closePicker(result: ImagePickerResult | null = null) {
    const resolve = pickerResolver.current
    pickerResolver.current = null
    setPickerOpen(false)
    resolve?.(result)
  }

  return (
    <>
      {conflict.dialog}
      <div className="min-h-32 space-y-2">
        {mode === 'editor' ? (
          <Editor
            clipboard={clipboard}
            bindImage={(image, imageSource) => {
              if (!mediaContext) return undefined
              const prefix = mediaAssetUrl({ ...mediaContext, path: '' })
              if (!imageSource.startsWith(prefix)) return undefined
              let path: string
              try {
                path = imageSource
                  .slice(prefix.length)
                  .split('/')
                  .map(decodeURIComponent)
                  .join('/')
              } catch {
                return undefined
              }
              image.classList.add('invisible')
              const alt = image.getAttribute('alt')
              const originalLabel = _t({ message: 'Load original image' })
              let actionable = false
              const binding = bindMediaImage(
                queryClient,
                { ...mediaContext, path, variant: 'preview' },
                image,
                ({ loaded, failed, loading, canLoadOriginal }) => {
                  image.classList.toggle(
                    'invisible',
                    !loaded && (!failed || loading),
                  )
                  const available = Boolean(
                    canLoadOriginal && failed && !loading,
                  )
                  if (actionable === available) return
                  actionable = available
                  image.classList.toggle('cursor-pointer', available)
                  if (available) {
                    image.tabIndex = 0
                    image.setAttribute('role', 'button')
                    image.alt = originalLabel
                  } else {
                    image.removeAttribute('tabindex')
                    image.removeAttribute('role')
                    if (alt === null) image.removeAttribute('alt')
                    else image.alt = alt
                  }
                },
              )
              const activate = (event: MouseEvent | KeyboardEvent) => {
                if (
                  !actionable ||
                  ('key' in event && !['Enter', ' '].includes(event.key))
                )
                  return
                event.preventDefault()
                event.stopImmediatePropagation()
                binding.retry()
              }
              image.addEventListener('click', activate, true)
              image.addEventListener('keydown', activate, true)
              return () => {
                image.removeEventListener('click', activate, true)
                image.removeEventListener('keydown', activate, true)
                binding.destroy()
              }
            }}
            ariaLabel={label}
            disabled={disabled}
            editorId={id}
            enableImagePasteDrop={Boolean(mediaContext) && canUseImages}
            enableImages={canUseImages}
            format={format}
            preserve={preserve}
            markdownHtml={markdownHtml}
            snippets={editorSnippets(options.snippets)}
            imageFallback={mediaContext ? 'none' : 'prompt-url'}
            value={editorValue}
            onChange={(nextValue) =>
              onChange(
                richTextValueForStorage(nextValue, media, mediaContext, syntax),
              )
            }
            onPendingUploadsChange={onPendingUploadsChange}
            onRequestImage={
              mediaContext && canUseImages ? requestImage : undefined
            }
            maxImageBytes={
              pickerMaxSize !== undefined
                ? Math.min(pickerMaxSize, MEDIA_UPLOAD_LIMIT)
                : MEDIA_UPLOAD_LIMIT
            }
            onUploadImages={
              mediaContext && canUseImages ? uploadImages : undefined
            }
          />
        ) : (
          <Textarea
            aria-label={_t({ message: `${label} source` })}
            className="min-h-32 font-mono"
            disabled={disabled}
            id={id}
            spellCheck={false}
            value={source}
            onChange={(event) => onChange(event.target.value)}
          />
        )}
      </div>
      {media && referenceContext && mediaContext ? (
        <MediaPickerDialog
          coordinates={{
            owner: referenceContext.owner,
            repo: referenceContext.repo,
            branch: referenceContext.branch,
            name: media.name,
          }}
          extensions={pickerExtensions}
          maxsize={pickerMaxSize}
          field={fieldTarget}
          initialPath={pickerPath}
          open={pickerOpen}
          title={_t({ message: 'Choose an image' })}
          onOpenChange={(open) => {
            if (!open) closePicker()
          }}
          onSelect={(path) =>
            closePicker({
              kind: 'url',
              src: mediaAssetUrl({ ...mediaContext, path }),
            })
          }
        />
      ) : null}
    </>
  )
}
