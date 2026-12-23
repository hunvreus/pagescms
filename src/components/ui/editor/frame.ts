import type { EditorView } from '@tiptap/pm/view'
import type { Fragment } from '@tiptap/pm/model'
import { Slice } from '@tiptap/pm/model'
import type { Editor } from '@tiptap/core'
import CopyLink from '@hugeicons/core-free-icons/CopyLinkIcon'
import { embedUrl } from '#/shared/embeds'
import type { I18n } from '@lingui/core'
import { msg } from '@lingui/core/macro'
import type { MarkdownHtmlPolicy } from './html-policy'
import { Node } from '@tiptap/core'

// randomUUID is unavailable on plain HTTP self-hosted installations.
// Markers must be unpredictable because the source is user-controlled.
export function frameId() {
  return 'frame-' + crypto.getRandomValues(new Uint32Array(4)).join('-')
}

// These node views use native DOM, so reuse the slash icon's paths directly.
function embedLabel(title: string, host?: string) {
  const label = document.createElement('span')
  label.className =
    'inline-flex min-w-0 max-w-full items-center gap-2 align-middle'
  const ns = 'http://www.w3.org/2000/svg'
  const icon = document.createElementNS(ns, 'svg')
  icon.setAttribute('viewBox', '0 0 24 24')
  icon.setAttribute('class', 'size-4 shrink-0 text-muted-foreground')
  icon.setAttribute('aria-hidden', 'true')
  icon.setAttribute('fill', 'none')
  icon.setAttribute('stroke', 'currentColor')
  icon.setAttribute('stroke-width', '1.5')
  icon.setAttribute('stroke-linecap', 'round')
  icon.setAttribute('stroke-linejoin', 'round')
  for (const [, attrs] of CopyLink) {
    const path = document.createElementNS(ns, 'path')
    path.setAttribute('d', String(attrs['d']))
    icon.appendChild(path)
  }
  label.appendChild(icon)
  for (const text of [title, host && host !== title ? host : '']) {
    if (!text) continue
    const part = document.createElement('span')
    part.className =
      text === title ? 'truncate font-medium' : 'truncate text-muted-foreground'
    part.textContent = text
    label.appendChild(part)
  }
  return label
}

// A list item's first paragraph cannot be replaced by an atomic block.
export function canInsertFrame(editor: Editor) {
  const { $from } = editor.state.selection
  if (
    !$from.parent.isTextblock ||
    editor.isActive('tableCell') ||
    editor.isActive('tableHeader')
  )
    return false
  const index = $from.index(-1)
  return $from
    .node(-1)
    .canReplaceWith(index, index + 1, editor.schema.nodes['frameBlock'])
}

// Never parse iframe markup into a live document. Only trusted editor import
// paths make these nodes. Pasted data-editor-* attributes are stripped.
export function frameNodes(policy?: MarkdownHtmlPolicy, i18n?: I18n) {
  return [false, true].map((block) =>
    Node.create({
      name: block ? 'frameBlock' : 'frameInline',
      group: block ? 'block' : 'inline',
      inline: !block,
      atom: true,
      addAttributes() {
        return { source: { default: '', rendered: false } }
      },
      parseHTML() {
        return [
          {
            priority: 3000,
            tag: (block ? 'div' : 'span') + '[data-editor-frame]',
            getAttrs: (el) => ({ source: el.textContent }),
          },
        ]
      },
      renderHTML({ node }) {
        return [
          block ? 'div' : 'span',
          { 'data-editor-frame': '' },
          String(node.attrs['source']),
        ]
      },
      renderMarkdown(node) {
        return String(node.attrs?.['source'] ?? '')
      },
      addNodeView() {
        return ({ node, editor, getPos }) => {
          const source = String(node.attrs['source'])
          // Markdown can group a leading comment with its iframe. Preserve the
          // original source for serialization and parse only the frame for display.
          const markup = frameMarkup(source)
          const frame = block ? resolveFrame(markup, policy) : undefined
          const dom = document.createElement(block ? 'div' : 'span')
          dom.dataset['editorFrame'] = ''
          dom.contentEditable = 'false'
          dom.className = block ? 'my-3 rounded-md' : 'rounded-md'
          if (!frame || !i18n) {
            const stored = singleFrame(markup)
            const src = stored?.getAttribute('src')
            const host = src && URL.canParse(src) ? new URL(src).hostname : ''
            const title = stored?.getAttribute('title')?.trim() || host
            const label = msg({ message: 'Preview disabled' })
            dom.classList.add(
              block ? 'flex' : 'inline-flex',
              'max-w-full',
              'flex-wrap',
              'items-center',
              'gap-x-3',
              'gap-y-1',
              'bg-muted',
              'px-3',
              'py-2',
              'text-sm',
            )
            const fallback = msg({ message: 'Embed' })
            const identity = embedLabel(
              title || (i18n ? i18n._(fallback) : (fallback.message ?? '')),
              host,
            )
            identity.classList.add('grow')
            dom.appendChild(identity)
            const status = document.createElement('span')
            status.className = 'ms-6 text-xs text-muted-foreground'
            status.textContent = i18n ? i18n._(label) : (label.message ?? '')
            dom.appendChild(status)
            return { dom }
          }
          dom.onclick = () => {
            const pos = getPos()
            if (pos === undefined || editor.isDestroyed) return
            editor.commands.setNodeSelection(pos)
            editor.view.focus()
          }
          const load = () => {
            const preview = document.createElement('iframe')
            preview.className =
              'block aspect-video max-h-[80vh] min-h-24 w-full rounded-md border-0'
            preview.title = frame.previewTitle
            if (frame.aspectRatio) preview.style.aspectRatio = frame.aspectRatio
            preview.loading = 'lazy'
            preview.referrerPolicy = frame.referrerPolicy
            preview.setAttribute(
              'sandbox',
              frame.custom
                ? 'allow-scripts'
                : 'allow-scripts allow-same-origin allow-presentation',
            )
            if (frame.allow) preview.allow = frame.allow
            preview.src = frame.src
            dom.replaceChildren(preview)
            return preview
          }
          if (policy?.embeds?.autoLoad === false) {
            const row = document.createElement('div')
            row.className =
              'flex items-center gap-3 rounded-md border bg-muted/40 px-3 py-2 text-sm'
            const label = embedLabel(frame.previewTitle, frame.title)
            const button = document.createElement('button')
            button.type = 'button'
            button.className =
              'ml-auto shrink-0 rounded-md px-2 py-1 font-medium hover:bg-muted'
            button.textContent = i18n._(msg({ message: 'Load preview' }))
            label.id = frameId()
            button.id = frameId()
            button.setAttribute('aria-labelledby', label.id + ' ' + button.id)
            button.onclick = (event) => {
              // Loading a preview is not a request to select the editable atom.
              event.stopPropagation()
              load().focus()
            }
            row.appendChild(label)
            row.appendChild(button)
            dom.appendChild(row)
          } else load()
          return {
            dom,
            stopEvent: (event) =>
              event.target instanceof HTMLButtonElement ||
              event.target instanceof HTMLIFrameElement,
            ignoreMutation: () => true,
          }
        }
      },
    }),
  )
}

export function serializeFrames(
  container: HTMLElement | DocumentFragment,
  serialize: () => string,
) {
  const frames = container.querySelectorAll('[data-editor-frame]')
  if (!frames.length) return serialize()
  const prefix = frameId()
  const values = Array.from(frames, (el, i) => {
    const source = el.textContent
    el.replaceWith(prefix + i + 'Z')
    return source
  })
  return serialize().replace(
    new RegExp(prefix + '(\\d+)Z', 'g'),
    (_, i: string) => values[Number(i)] ?? '',
  )
}

export function matches(element: Element, selectors: string[] = []) {
  return selectors.some((selector) => {
    try {
      return element.matches(selector)
    } catch {
      return false
    }
  })
}

function frameMarkup(source: string) {
  let markup = source.trim()
  while (markup.startsWith('<!--')) {
    const end = /--!?>/.exec(markup)
    if (!end) break
    markup = markup.slice(end.index + end[0].length).trimStart()
  }
  return markup
}

export function singleFrame(raw: string) {
  if (!/^<iframe[\s>]/i.test(raw) || !/<\/iframe\s*>$/i.test(raw)) return
  const t = document.createElement('template')
  t.innerHTML = raw
  const el = t.content.firstElementChild
  if (el?.localName === 'iframe' && t.content.childNodes.length === 1) return el
}

export function resolveFrame(input: string, policy?: MarkdownHtmlPolicy) {
  if (!policy?.embeds) return
  const raw = input.trim()
  const original = singleFrame(raw)
  const blocked = (el: Element) =>
    matches(el, policy.drop) || matches(el, policy.strip)
  if (original && blocked(original)) return
  const target = embedUrl(original?.getAttribute('src') ?? raw, policy.embeds)
  if (!target) return
  // Never pass through source attributes or load the provider during conversion.
  const el = document.createElement('iframe')
  el.src = target.src
  el.title = original?.getAttribute('title')?.trim() || target.title
  for (const [key, fallback] of [
    ['width', '560'],
    ['height', '315'],
  ] as const) {
    const value = original?.getAttribute(key)
    el.setAttribute(key, value && /^\d{1,4}%?$/.test(value) ? value : fallback)
  }
  el.loading = 'lazy'
  el.referrerPolicy = target.custom
    ? 'no-referrer'
    : 'strict-origin-when-cross-origin'
  if (
    !target.custom &&
    target.src.startsWith('https://open.spotify.com/embed/')
  )
    el.allow = 'encrypted-media'
  if (target.custom) el.setAttribute('sandbox', 'allow-scripts')
  else el.allowFullscreen = true
  if (blocked(el)) return
  const width = Number(el.width)
  const height = Number(el.height)
  return {
    ...target,
    source: el.outerHTML,
    previewTitle: el.title,
    allow: el.allow,
    referrerPolicy: el.referrerPolicy,
    aspectRatio: width > 0 && height > 0 ? width + ' / ' + height : undefined,
  }
}

function containsFrame(fragment: Fragment): boolean {
  return fragment.content.some(
    (node) =>
      node.type.name === 'frameBlock' ||
      node.type.name === 'frameInline' ||
      (node.type.name.startsWith('keptHtml') &&
        /<iframe[\s/>]/i.test(String(node.attrs['source']))) ||
      (!node.isLeaf && containsFrame(node.content)),
  )
}

// A clipboard token can only select a slice we already have in this editor.
// Never rebuild a trusted frame from HTML supplied by another application.
export function frameClipboard() {
  let copied: { token: string; content: unknown } | undefined
  function copy(view: EditorView, event: ClipboardEvent) {
    const data = event.clipboardData
    const { selection } = view.state
    if (!data || selection.empty) return false
    const slice = selection.content()
    if (!containsFrame(slice.content)) return false
    const { dom, text } = view.serializeForClipboard(slice)
    const marker = dom.querySelector('[data-editor-frame]')
    if (!marker) return false
    const token = frameId()
    marker.setAttribute('data-editor-frame', token)
    data.clearData()
    data.setData('text/html', dom.innerHTML)
    data.setData('text/plain', text)
    // Source mode unmounts the editor. Keep only data, never its schema or view.
    copied = { token, content: slice.toJSON() }
    event.preventDefault()
    if (event.type === 'cut' && view.editable)
      view.dispatch(
        view.state.tr
          .deleteSelection()
          .scrollIntoView()
          .setMeta('uiEvent', 'cut'),
      )
    return true
  }
  function paste(view: EditorView, event: ClipboardEvent) {
    const data = event.clipboardData
    if (
      !copied ||
      !data ||
      data.files.length ||
      view.state.selection.$from.parent.type.spec.code
    )
      return false
    const html = data.getData('text/html')
    if (!html.includes(copied.token)) return false
    const template = document.createElement('template')
    template.innerHTML = html
    if (
      !template.content.querySelector(
        '[data-editor-frame="' + copied.token + '"]',
      )
    )
      return false
    view.dispatch(
      view.state.tr
        .replaceSelection(Slice.fromJSON(view.state.schema, copied.content))
        .scrollIntoView()
        .setMeta('paste', true)
        .setMeta('uiEvent', 'paste'),
    )
    return true
  }
  return { copy, paste }
}
