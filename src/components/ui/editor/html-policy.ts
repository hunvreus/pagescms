import type { EmbedOptions } from '#/shared/embeds'
import { frameId, frameNodes, serializeFrames, matches } from './frame'
import { TemplateLexer, templateLinks } from './preserve'
import type { templateSyntax } from './preserve'
import type { I18n } from '@lingui/core'
import { msg } from '@lingui/core/macro'
import DOMPurify from 'dompurify'
import {
  Extension as TiptapExtension,
  Node as TiptapNode,
  Mark as TiptapMark,
  generateJSON,
} from '@tiptap/core'
import type { JSONContent, Editor } from '@tiptap/core'
import { Lexer, Marked, marked } from 'marked'
import { NodeSelection, TextSelection } from '@tiptap/pm/state'
import type { EditorView, ViewMutationRecord } from '@tiptap/pm/view'
import { DOMSerializer, Slice } from '@tiptap/pm/model'
import type { Node as ProseMirrorNode } from '@tiptap/pm/model'

export type MarkdownHtmlPolicy = {
  embeds?: EmbedOptions
  keep?: string[]
  strip?: string[]
  drop?: string[]
  /** Additional attributes to preserve. Unsafe attributes and URLs remain forbidden. */
  attributes?: string[]
}

// A native selectionchange can arrive after the first keypress. Commit a click
// in text before an immediate Enter / paste can target the previous block.
export function selectClickedText(view: EditorView, event: MouseEvent) {
  if (event.shiftKey || event.metaKey || event.ctrlKey || event.altKey)
    return false
  if (
    event.target instanceof Element &&
    event.target.closest('[contenteditable="false"]')
  )
    return false
  const selection = view.dom.ownerDocument.getSelection()
  const anchor = selection?.anchorNode
  if (
    !selection?.isCollapsed ||
    !anchor ||
    anchor.nodeType !== 3 ||
    !view.dom.contains(anchor) ||
    !(event.target instanceof Element) ||
    !event.target.contains(anchor)
  )
    return false
  const position = view.posAtDOM(anchor, selection.anchorOffset)
  if (view.state.selection.empty && view.state.selection.from === position)
    return false
  if (!view.state.doc.resolve(position).parent.inlineContent) return false
  view.dispatch(
    view.state.tr.setSelection(TextSelection.create(view.state.doc, position)),
  )
  return true
}

export function createMarkdownParser(
  syntax?: ReturnType<typeof templateSyntax>,
) {
  const parser = new Marked()
  if (syntax?.enabled) {
    parser.Lexer = TemplateLexer
    parser.lexer = (source, options = parser.defaults) =>
      new TemplateLexer(options).lex(source)
    parser.use(templateLinks(syntax))
  }
  // Tiptap types this option as the global callable marked export, but its
  // manager uses the same lexer/use/parse methods supplied by a Marked instance.
  return Object.assign(parser, {
    getDefaults: marked.getDefaults,
  }) as unknown as typeof marked
}
const htmlMarkdown = createMarkdownParser()

const containers = [
  'div',
  'section',
  'article',
  'aside',
  'header',
  'footer',
  'details',
  'summary',
  'dl',
  'dt',
  'dd',
]
const safeAttributes = [
  'class',
  'id',
  'href',
  'src',
  'alt',
  'title',
  'width',
  'height',
  'colspan',
  'rowspan',
  'start',
  'open',
]
const forbiddenTags = [
  'script',
  'style',
  'iframe',
  'object',
  'embed',
  'form',
  'input',
  'button',
  'textarea',
  'select',
  'meta',
  'link',
  'base',
  'math',
  'template',
  'foreignobject',
  'use',
  'image',
  'animate',
  'animatemotion',
  'animatetransform',
  'set',
]

const svgTags = new Set([
  'svg',
  'g',
  'defs',
  'path',
  'circle',
  'ellipse',
  'rect',
  'line',
  'polyline',
  'polygon',
  'title',
  'desc',
  'text',
  'tspan',
  'lineargradient',
  'radialgradient',
  'stop',
  'clippath',
  'mask',
])
const svgAttributes = new Set([
  'class',
  'id',
  'xmlns',
  'viewbox',
  'width',
  'height',
  'x',
  'y',
  'x1',
  'y1',
  'x2',
  'y2',
  'cx',
  'cy',
  'r',
  'rx',
  'ry',
  'd',
  'points',
  'fill',
  'fill-rule',
  'fill-opacity',
  'stroke',
  'stroke-width',
  'stroke-linecap',
  'stroke-linejoin',
  'stroke-miterlimit',
  'stroke-dasharray',
  'stroke-dashoffset',
  'stroke-opacity',
  'opacity',
  'transform',
  'preserveaspectratio',
  'offset',
  'stop-color',
  'stop-opacity',
  'gradientunits',
  'gradienttransform',
  'spreadmethod',
  'fx',
  'fy',
  'text-anchor',
  'dominant-baseline',
  'font-size',
  'clip-path',
  'mask',
  'role',
  'aria-label',
  'aria-labelledby',
  'aria-describedby',
  'aria-hidden',
  'focusable',
])

function isSvg(element: Element) {
  return element.namespaceURI === 'http://www.w3.org/2000/svg'
}

function action(element: Element, policy?: MarkdownHtmlPolicy) {
  if (matches(element, policy?.drop)) return 'drop'
  if (matches(element, policy?.strip)) return 'strip'
  if (matches(element, policy?.keep)) return 'keep'
  return null
}

/** Apply selectors to the original tree, then sanitize every retained descendant. */
export function sanitizeEditorHtml(html: string, policy?: MarkdownHtmlPolicy) {
  return sanitizeFragment(html, policy)
}

function sanitizeFragment(
  html: string,
  policy?: MarkdownHtmlPolicy,
  markers?: ReadonlyMap<string, HTMLElement>,
) {
  if (typeof document === 'undefined') return ''
  const template = document.createElement('template')
  // Sanitization comes before selectors as well as after them, so forbidden elements
  // cannot be converted into visible text or recovered through a keep rule.
  template.innerHTML = DOMPurify.sanitize(html, {
    FORBID_TAGS: forbiddenTags,
    FORBID_ATTR: ['style', 'srcdoc', 'is'],
    ADD_ATTR: policy?.attributes ?? [],
  })
  const decisions = new Map(
    Array.from(template.content.querySelectorAll('*')).map((element) => [
      element,
      // Apply policy to stored frames once, never to their internal stand-ins.
      markers?.has(element.getAttribute('title') ?? '')
        ? null
        : action(element, policy),
    ]),
  )
  const visit = (element: Element) => {
    if (isSvg(element) && !svgTags.has(element.localName.toLowerCase())) {
      element.remove()
      return
    }
    const decision = decisions.get(element)
    if (decision === 'drop') {
      element.remove()
      return
    }
    for (const child of Array.from(element.children)) visit(child)
    if (decision === 'strip') {
      element.replaceWith(document.createTextNode(element.textContent))
      return
    }
    for (const attribute of Array.from(element.attributes)) {
      const name = attribute.name.toLowerCase()
      if (isSvg(element)) {
        // Static SVG only: no links, external resources, styles or animation.
        if (
          !svgAttributes.has(name) ||
          /\\|\/\*|\*\//.test(attribute.value) ||
          (/url\s*\(/i.test(attribute.value) &&
            !/^url\(\s*['"]?#[\w.-]+['"]?\s*\)$/i.test(attribute.value))
        ) {
          element.removeAttribute(attribute.name)
        }
        continue
      }
      if (
        !safeAttributes.includes(name) &&
        !policy?.attributes?.includes(name)
      ) {
        element.removeAttribute(attribute.name)
      }
      // Internal source-node metadata must never be accepted from pasted HTML.
      if (
        name.startsWith('on') ||
        name === 'style' ||
        name.startsWith('data-editor-')
      ) {
        element.removeAttribute(attribute.name)
      }
    }
  }
  for (const element of Array.from(template.content.children)) visit(element)
  return DOMPurify.sanitize(template.innerHTML, {
    FORBID_TAGS: forbiddenTags,
    FORBID_ATTR: ['style', 'srcdoc', 'is'],
    ADD_ATTR: policy?.attributes ?? [],
  })
}

/** Close kept clipboard nodes; plain-text pastes have no kept nodes and use normal handling. */
export function pasteKeptHtml(view: EditorView, slice: Slice) {
  const kept: ProseMirrorNode[] = []
  slice.content.descendants((node) => {
    if (
      node.type.name.startsWith('htmlContainer_') ||
      node.type.name.startsWith('keptHtml') ||
      node.marks.some((mark) => mark.type.name === 'htmlSpan')
    )
      kept.push(node)
  })
  if (kept.length === 0) return false
  // transformPastedHTML already sanitized and applied selectors to the original tree.
  view.dispatch(
    view.state.tr
      .replaceSelection(new Slice(slice.content, 0, 0))
      .scrollIntoView()
      .setMeta('paste', true)
      .setMeta('uiEvent', 'paste'),
  )
  return true
}

// Stored fragments have already passed selector rules. Reapply only the safety
// boundary when rendering/exporting; positional rules must not run repeatedly.
function sanitizeStoredHtml(html: string, policy?: MarkdownHtmlPolicy) {
  return sanitizeEditorHtml(
    html,
    policy?.attributes ? { attributes: policy.attributes } : undefined,
  )
}

const omitted = (block: boolean): JSONContent => ({
  type: block ? 'omittedHtmlBlock' : 'omittedHtmlInline',
})
const sourceNode = (source: string, block: boolean): JSONContent => ({
  type: block ? 'htmlSourceBlock' : 'htmlSourceInline',
  attrs: { source },
})

function sourceMarkdown(source: string, block: boolean) {
  // Opaque components remain source. If edited source includes browser-executable
  // HTML, export it as code rather than letting the source node bypass the policy.
  const template = document.createElement('template')
  template.innerHTML = source
  const purifier = DOMPurify(window)
  const unsafe = Array.from(template.content.querySelectorAll('*')).some(
    (element) =>
      forbiddenTags.includes(element.tagName.toLowerCase()) ||
      Array.from(element.attributes).some((attribute) => {
        const name = attribute.name.toLowerCase()
        return (
          name.startsWith('on') ||
          ['style', 'srcdoc', 'is'].includes(name) ||
          ([
            'href',
            'src',
            'xlink:href',
            'action',
            'formaction',
            'poster',
            'background',
          ].includes(name) &&
            !purifier.isValidAttribute(
              element.tagName.toLowerCase(),
              name,
              attribute.value,
            ))
        )
      }),
  )
  if (!unsafe) return source
  const runs = source.match(/`+/g) ?? []
  const delimiter = '`'.repeat(
    Math.max(block ? 2 : 0, ...runs.map((run) => run.length)) + 1,
  )
  return block
    ? `${delimiter}html\n${source}\n${delimiter}`
    : `${delimiter} ${source.replace(/\n/g, ' ')} ${delimiter}`
}

function serializeNode(editor: Editor, node: JSONContent) {
  const inert = document.implementation.createHTMLDocument()
  const dom = DOMSerializer.fromSchema(editor.schema).serializeNode(
    editor.schema.nodeFromJSON(node),
    { document: inert },
  )
  const template = inert.createElement('template')
  template.content.append(dom)
  return serializeFrames(template.content, () => template.innerHTML)
}

// Use Marked's HTML tokens, including its handling of quoted attributes and code,
// rather than matching closing tags with a regular expression.
function htmlFragment(src: string) {
  if (!src.startsWith('<')) return undefined
  const tokens = new Lexer(htmlMarkdown.defaults).inlineTokens(src)
  const first = tokens.at(0)
  if (!first || first.type !== 'html') return undefined
  const opening = first.raw.match(/^<([\w-]+)(?:\s|\/?>)/)
  if (!opening || first.raw.endsWith('/>') || /^<!--/.test(first.raw))
    return first.raw
  const tag = opening.at(1)?.toLowerCase()
  if (['br', 'hr', 'img', 'input', 'meta', 'link', 'wbr'].includes(tag ?? ''))
    return first.raw
  let depth = 0
  let raw = ''
  for (const token of tokens) {
    raw += token.raw
    if (token.type !== 'html') continue
    const name = token.raw.match(/^<(\/?)([\w-]+)(?:\s|\/?>)/)
    if (name?.at(2)?.toLowerCase() !== tag) continue
    depth += name?.at(1) ? -1 : token.raw.endsWith('/>') ? 0 : 1
    if (depth === 0) return raw
  }
  return first.raw
}

/** Preserve only real iframe elements from stored content, never pasted HTML. */
export function importEditorHtml(html: string, policy?: MarkdownHtmlPolicy) {
  if (typeof document === 'undefined') return ''
  if (!/<iframe[\s/>]/i.test(html)) return sanitizeEditorHtml(html, policy)
  const template = document.createElement('template')
  template.innerHTML = html
  const frames = template.content.querySelectorAll('iframe')
  if (!frames.length) return sanitizeEditorHtml(html, policy)
  // Mark candidate offsets in a separate, inert parse. Only actual iframe
  // elements get an attribute, never lookalikes in comments, text or attributes.
  const key = 'data-' + frameId()
  const indexed = document.createElement('template')
  indexed.innerHTML = html.replace(
    /<iframe(?=[\s/>])/gi,
    (tag, offset: number) => tag + ' ' + key + '=' + offset + ' ',
  )
  const positions = indexed.content.querySelectorAll('iframe')
  const pattern =
    /<iframe(?=[\s/>])(?:[^"'>]|"[^"]*"|'[^']*')*>[\s\S]*?<\/iframe\s*>/iy
  const markers = new Map<string, HTMLElement>()
  for (const [index, el] of frames.entries()) {
    const offset =
      positions.length === frames.length
        ? positions[index].getAttribute(key)
        : null
    let raw = el.outerHTML
    if (offset) {
      pattern.lastIndex = Number(offset)
      const match = pattern.exec(html)
      if (match) {
        const fragment = document.createElement('template')
        fragment.innerHTML = match[0]
        if (
          fragment.content.childNodes.length === 1 &&
          fragment.content.firstElementChild?.outerHTML === el.outerHTML
        )
          raw = match[0]
      }
    }
    if (action(el, policy) === 'drop' || action(el, policy) === 'strip') {
      el.remove()
      continue
    }
    const marker = document.createElement('span')
    marker.title = frameId()
    const atom = document.createElement(
      el.closest(
        'p,span,a,h1,h2,h3,h4,h5,h6,summary,em,strong,b,i,u,s,small,mark,sub,sup,del,ins,figcaption,li,td,th',
      )
        ? 'span'
        : 'div',
    )
    atom.dataset['editorFrame'] = ''
    atom.textContent = raw
    markers.set(marker.title, atom)
    el.replaceWith(marker)
  }
  template.innerHTML = sanitizeFragment(template.innerHTML, policy, markers)
  for (const el of template.content.querySelectorAll('span[title]')) {
    const atom = markers.get(el.getAttribute('title') ?? '')
    if (atom) el.replaceWith(atom)
  }
  return template.innerHTML
}

function expandMarkdownHtml(html: string, policy?: MarkdownHtmlPolicy) {
  const parser = new Marked()
  // A standalone icon is a block child, not a Markdown paragraph containing SVG.
  parser.use({
    extensions: [
      {
        name: 'svgBlock',
        level: 'block',
        tokenizer(src) {
          if (!/^<svg(?:\s|>)/i.test(src)) return undefined
          const raw = htmlFragment(src)
          return raw ? { type: 'svgBlock', raw } : undefined
        },
        renderer(token) {
          return token.raw
        },
      },
    ],
  })
  const expand = (fragment: string): string => {
    const raw = htmlFragment(fragment)
    if (!raw) return fragment
    const parts = new Lexer(htmlMarkdown.defaults).inlineTokens(raw)
    const opening = parts.at(0)
    const closing = parts.at(-1)
    if (!opening) return fragment
    const name = opening.raw
      .match(/^<([\w-]+)(?:\s|>)/)
      ?.at(1)
      ?.toLowerCase()
    if (
      !name ||
      ![...containers, 'span'].includes(name) ||
      closing?.type !== 'html' ||
      !closing.raw.toLowerCase().startsWith(`</${name}`)
    )
      return fragment
    const template = document.createElement('template')
    template.innerHTML = opening.raw
    const root = template.content.firstElementChild
    if (!root || action(root, policy) !== 'keep') return fragment
    const inner = raw.slice(opening.raw.length, -closing.raw.length)
    // Parse the original source once. DOM innerHTML would escape blockquote/code
    // characters and parsing it repeatedly would reinterpret escaped Markdown.
    const content =
      name === 'span' || name === 'summary'
        ? parser.parseInline(inner, { async: false })
        : parser.parse(inner, { async: false })
    return opening.raw + content + closing.raw + fragment.slice(raw.length)
  }
  parser.use({ renderer: { html: (token) => expand(token.text) } })
  return expand(html)
}

export function createMarkdownHtmlExtensions(
  policy?: MarkdownHtmlPolicy,
  i18n?: I18n,
) {
  let currentEditor: Editor
  const nodes: ReturnType<typeof TiptapNode.create>[] = containers.map((tag) =>
    TiptapNode.create({
      name: `htmlContainer_${tag}`,
      group: tag === 'dt' || tag === 'dd' ? undefined : 'block',
      content:
        tag === 'dl'
          ? '(htmlContainer_dt | htmlContainer_dd)*'
          : tag === 'summary' || tag === 'dt'
            ? 'inline*'
            : 'block*',
      defining: true,
      addAttributes() {
        return {
          attributes: {
            default: {},
            parseHTML: (element) =>
              Object.fromEntries(
                Array.from(element.attributes)
                  .filter(
                    (attribute) =>
                      safeAttributes.includes(attribute.name) ||
                      policy?.attributes?.includes(attribute.name),
                  )
                  .map((attribute) => [attribute.name, attribute.value]),
              ),
            renderHTML: (attrs) =>
              attrs['attributes'] as Record<string, string>,
          },
        }
      },
      parseHTML() {
        return [
          {
            tag,
            getAttrs: (element) => {
              if (action(element, policy) === 'keep') return {}
              // A kept definition list needs its structural children, just as
              // a table needs rows and cells; no extra keep rules are required.
              const list =
                tag === 'dt' || tag === 'dd' ? element.closest('dl') : null
              return list && action(list, policy) === 'keep' ? {} : false
            },
          },
        ]
      },
      renderHTML({ HTMLAttributes }) {
        return [tag, HTMLAttributes, 0]
      },
      ...(tag === 'details'
        ? {
            addNodeView() {
              return ({ node }: { node: ProseMirrorNode }) => {
                const dom = document.createElement('details')
                for (const [name, value] of Object.entries(
                  node.attrs['attributes'] ?? {},
                ))
                  dom.setAttribute(name, String(value))
                // Keep descendants accessible for editing without changing saved open state.
                dom.open = true
                dom.addEventListener('toggle', () => {
                  if (!dom.open) dom.open = true
                })
                return {
                  dom,
                  contentDOM: dom,
                  ignoreMutation: (mutation: ViewMutationRecord) =>
                    mutation.type === 'attributes' &&
                    mutation.target === dom &&
                    mutation.attributeName === 'open',
                }
              }
            },
          }
        : {}),
      renderMarkdown(node) {
        return serializeNode(currentEditor, node)
      },
    }),
  )

  nodes.push(...frameNodes(policy, i18n))
  for (const block of [false, true]) {
    nodes.push(
      TiptapNode.create({
        name: block ? 'omittedHtmlBlock' : 'omittedHtmlInline',
        group: block ? 'block' : 'inline',
        inline: !block,
        atom: true,
        selectable: false,
        renderHTML() {
          return [block ? 'div' : 'span', { hidden: '' }]
        },
        renderMarkdown() {
          return ''
        },
      }),
    )
    nodes.push(
      TiptapNode.create({
        name: block ? 'htmlSourceBlock' : 'htmlSourceInline',
        group: block ? 'block' : 'inline',
        inline: !block,
        atom: true,
        addAttributes() {
          return { source: { default: '', rendered: false } }
        },
        // Source is text in HTML output; it must not become executable markup.
        renderHTML({ node }) {
          return [block ? 'pre' : 'code', {}, node.attrs['source'] as string]
        },
        renderMarkdown(node) {
          return sourceMarkdown(String(node.attrs?.['source'] ?? ''), block)
        },
        addNodeView() {
          return ({ node, getPos, editor }) => {
            const dom = document.createElement(block ? 'pre' : 'code')
            dom.dataset['editorHtmlSource'] = ''
            dom.textContent = String(node.attrs['source'] ?? '')
            const updateTitle = () => {
              dom.title = i18n
                ? i18n._(msg({ message: 'Double-click to edit source' }))
                : 'Double-click to edit source'
            }
            updateTitle()
            const unsubscribe = i18n?.on('change', updateTitle)
            dom.contentEditable = 'false'
            dom.addEventListener('dblclick', () => {
              if (!editor.isEditable) return
              const source = window.prompt(
                i18n ? i18n._(msg({ message: 'Edit source' })) : 'Edit source',
                String(node.attrs['source'] ?? ''),
              )
              const pos = getPos()
              if (source !== null && typeof pos === 'number') {
                editor.view.dispatch(
                  editor.state.tr.setNodeMarkup(pos, undefined, { source }),
                )
              }
            })
            return { dom, destroy: unsubscribe }
          }
        },
      }),
    )
  }

  const inlineTags = [
    'a',
    'strong',
    'b',
    'em',
    'i',
    'u',
    's',
    'del',
    'code',
    'img',
    'br',
    'span',
    'abbr',
    'cite',
    'q',
    'time',
    'small',
    'sub',
    'sup',
    'kbd',
    'mark',
    'label',
  ]
  // Kept elements are atomic. Save their imported frame sources separately
  // from the sanitized wrapper, and only render inert stand-ins in the DOM.
  const keptSource = (element: Element) => {
    const copy = element.cloneNode(true) as HTMLElement
    return serializeFrames(copy, () =>
      sanitizeStoredHtml(copy.outerHTML, policy),
    )
  }
  const keptDom = (source: string) => {
    const template = document.createElement('template')
    template.innerHTML = importEditorHtml(
      source,
      policy?.attributes ? { attributes: policy.attributes } : undefined,
    )
    return template
  }
  // A wrapper edit may retain existing frames, but cannot introduce new ones.
  const editKeptSource = (source: string, original: string) => {
    const selector = '[data-editor-frame]'
    const allowed = Array.from(
      keptDom(original).content.querySelectorAll(selector),
      (el) => el.textContent,
    )
    if (!allowed.length) return sanitizeEditorHtml(source, policy)
    const template = document.createElement('template')
    template.innerHTML = importEditorHtml(source, policy)
    for (const frame of template.content.querySelectorAll(selector)) {
      const index = allowed.indexOf(frame.textContent)
      if (index < 0) frame.remove()
      else allowed.splice(index, 1)
    }
    return serializeFrames(template.content, () => template.innerHTML)
  }
  const rawDom = (source: string, block: boolean) => {
    const template = keptDom(source)
    if (
      template.content.childNodes.length === 1 &&
      template.content.firstElementChild
    )
      return template.content.firstElementChild
    const wrapper = document.createElement(block ? 'div' : 'span')
    wrapper.appendChild(template.content)
    return wrapper
  }
  for (const block of [false, true]) {
    nodes.push(
      TiptapNode.create({
        name: block ? 'keptHtmlBlock' : 'keptHtmlInline',
        group: block ? 'block' : 'inline',
        inline: !block,
        atom: true,
        priority: 50,
        addAttributes() {
          return { source: { default: '', rendered: false } }
        },
        parseHTML() {
          return [
            {
              tag: '*',
              priority: 2000,
              getAttrs: (element) => {
                const tag = element.tagName.toLowerCase()
                if (tag === 'svg') {
                  const inline = Boolean(
                    element.closest(
                      'p, h1, h2, h3, h4, h5, h6, span, a, summary',
                    ),
                  )
                  return inline === !block
                    ? { source: keptSource(element) }
                    : false
                }
                // A single linked image has its own editable image node.
                if (
                  tag === 'a' &&
                  element.children.length === 1 &&
                  element.firstElementChild?.tagName === 'IMG' &&
                  !element.textContent.trim()
                )
                  return false
                const nestedSpan =
                  tag === 'span' &&
                  Array.from(element.querySelectorAll('span')).some(
                    (child) => action(child, policy) === 'keep',
                  )
                if (
                  containers.includes(tag) ||
                  (tag === 'span' && !nestedSpan) ||
                  inlineTags.includes(tag) === block ||
                  action(element, policy) !== 'keep'
                )
                  return false
                return {
                  source: keptSource(element),
                }
              },
            },
          ]
        },
        renderHTML({ node }) {
          return rawDom(String(node.attrs['source'] ?? ''), block)
        },
        renderMarkdown(node) {
          const template = keptDom(String(node.attrs?.['source'] ?? ''))
          return serializeFrames(template.content, () => template.innerHTML)
        },
        addNodeView() {
          return ({ node, editor, getPos }) => {
            const dom = rawDom(
              String(node.attrs['source'] ?? ''),
              block,
            ) as HTMLElement
            for (const frame of dom.querySelectorAll('[data-editor-frame]'))
              frame.textContent = i18n
                ? i18n._(msg({ message: 'Preview disabled' }))
                : 'Preview disabled'
            dom.setAttribute('contenteditable', 'false')
            const updateTitle = () => {
              dom.title = i18n
                ? i18n._(msg({ message: 'Double-click to edit HTML' }))
                : 'Double-click to edit HTML'
            }
            updateTitle()
            const unsubscribe = i18n?.on('change', updateTitle)
            // Keep native selection from replacing the fragment selection in Firefox.
            dom.addEventListener('mousedown', (event) => {
              event.preventDefault()
              if (editor.isEditable) editor.view.focus()
            })
            // Preview links are content to edit, never navigation controls.
            dom.addEventListener('click', (event) => {
              event.preventDefault()
              if (!editor.isEditable) return
              const pos = getPos()
              if (typeof pos !== 'number') return
              editor.view.focus()
              editor.view.dispatch(
                editor.state.tr.setSelection(
                  NodeSelection.create(editor.state.doc, pos),
                ),
              )
            })
            dom.addEventListener('auxclick', (event) => event.preventDefault())
            dom.addEventListener('dblclick', () => {
              if (!editor.isEditable) return
              const source = window.prompt(
                i18n ? i18n._(msg({ message: 'Edit HTML' })) : 'Edit HTML',
                String(node.attrs['source'] ?? ''),
              )
              const pos = getPos()
              if (
                source !== null &&
                source !== node.attrs['source'] &&
                typeof pos === 'number'
              )
                editor.view.dispatch(
                  editor.state.tr.setNodeMarkup(pos, undefined, {
                    source: editKeptSource(
                      source,
                      String(node.attrs['source'] ?? ''),
                    ),
                  }),
                )
            })
            return { dom, destroy: unsubscribe }
          }
        },
      }),
    )
  }

  nodes.push(
    TiptapNode.create({
      name: 'markdownHtmlPolicy',
      priority: 110,
      onBeforeCreate() {
        currentEditor = this.editor
      },
      group: 'block',
      atom: true,
      renderHTML() {
        return ['div', { hidden: '' }]
      },
      markdownTokenName: 'html',
      markdownTokenizer: {
        name: 'htmlPolicyBlock',
        level: 'block',
        start: (src) => {
          const match = /(?:^|\n)</.exec(src)
          return match ? match.index + (match[0].startsWith('\n') ? 1 : 0) : -1
        },
        tokenize: (src) => {
          const raw = htmlFragment(src)
          return raw && /^(?:[ \t]*\n|[ \t]*$)/.test(src.slice(raw.length))
            ? { type: 'html', raw, text: raw, block: true }
            : undefined
        },
      },
      parseMarkdown(token) {
        const block = Boolean(token['block'])
        const html = String(token.raw ?? token.text ?? '')
        const original = document.createElement('template')
        original.innerHTML = html
        const root = original.content.firstElementChild
        const decision = root ? action(root, policy) : null
        if (decision === 'drop') return omitted(block)
        if (decision === 'strip') {
          const text = document.createElement('template')
          text.innerHTML = sanitizeEditorHtml(html, policy)
          const value = text.content.textContent
          if (!value) return omitted(block)
          return block
            ? { type: 'paragraph', content: [{ type: 'text', text: value }] }
            : { type: 'text', text: value }
        }
        if (
          root?.localName === 'iframe' &&
          original.content.childElementCount === 1 &&
          html.trim().toLowerCase().endsWith('</iframe>') &&
          !original.content.textContent.trim()
        ) {
          return {
            type: block ? 'frameBlock' : 'frameInline',
            attrs: { source: html.trim() },
          }
        }
        // Unsupported syntax anywhere in a fragment must not disappear inside
        // an otherwise editable wrapper. Keep that fragment as visible source.
        const opaque = new Lexer(htmlMarkdown.defaults)
          .inlineTokens(html)
          .some((part) => {
            if (part.type !== 'html') return false
            if (part.raw.startsWith('<!--')) return true
            const component = part.raw.match(/^<([A-Z][\w.-]*)(?:\s|\/?>)/)
            return Boolean(
              component?.[1] && component[1] !== component[1].toUpperCase(),
            )
          })
        if (opaque) return sourceNode(html, block)
        const safe = importEditorHtml(expandMarkdownHtml(html, policy), policy)
        if (!safe.trim()) return omitted(block)
        const parsed = generateJSON(
          !block && /^<svg(?:\s|>)/i.test(safe) ? `<p>${safe}</p>` : safe,
          currentEditor.extensionManager.extensions,
        ) as JSONContent
        if (block)
          return parsed.content?.length ? parsed.content : omitted(true)
        const inline =
          parsed.content?.flatMap((node) =>
            node.type === 'paragraph' ? (node.content ?? []) : [node],
          ) ?? []
        if (
          inline.some(
            (node) =>
              !new Map(Object.entries(currentEditor.schema.nodes)).get(
                node.type ?? '',
              )?.isInline,
          )
        )
          return sourceNode(html, false)
        return inline.length ? inline : omitted(false)
      },
    }),
  )
  // Inline HTML must use a custom token: Tiptap's built-in inline HTML path
  // bypasses parseMarkdown hooks and would otherwise bypass our filtering.
  const blockHandler = nodes.at(-1)
  if (!blockHandler) throw new Error('Missing HTML policy handler')
  nodes.push(
    blockHandler.extend({
      name: 'markdownHtmlPolicyInline',
      markdownTokenName: 'htmlPolicyInline',
      markdownTokenizer: {
        name: 'htmlPolicyInline',
        level: 'inline',
        start: '<',
        tokenize: (src) => {
          const raw = htmlFragment(src)
          return raw
            ? { type: 'htmlPolicyInline', raw, text: raw, block: false }
            : undefined
        },
      },
    }),
  )
  const span = TiptapMark.create({
    name: 'htmlSpan',
    addAttributes() {
      return {
        attributes: {
          default: {},
          parseHTML: (element) =>
            Object.fromEntries(
              Array.from(element.attributes)
                .filter(
                  (attribute) =>
                    safeAttributes.includes(attribute.name) ||
                    policy?.attributes?.includes(attribute.name),
                )
                .map((attribute) => [attribute.name, attribute.value]),
            ),
          renderHTML: (attrs) => attrs['attributes'] as Record<string, string>,
        },
      }
    },
    parseHTML() {
      return [
        {
          tag: 'span',
          getAttrs: (element) =>
            action(element, policy) === 'keep' ? {} : false,
        },
      ]
    },
    renderHTML({ HTMLAttributes }) {
      return ['span', HTMLAttributes, 0]
    },
    renderMarkdown(node, helpers) {
      const element = document.createElement('span')
      for (const [name, value] of Object.entries(
        node.attrs?.['attributes'] ?? {},
      ))
        element.setAttribute(name, String(value))
      return element.outerHTML.replace(
        '</span>',
        helpers.renderChildren(node) + '</span>',
      )
    },
  })
  const linkAttributes = TiptapExtension.create({
    name: 'htmlLinkAttributes',
    addGlobalAttributes() {
      // Leave Link's own attributes (especially href) under its control so URL
      // edits cannot be overwritten by preserved source attributes.
      const native = ['href', 'target', 'rel', 'class', 'title']
      const attributes = [
        ...new Set(['id', ...(policy?.attributes ?? [])]),
      ].filter(
        (name) =>
          !native.includes(name) && !/^on/i.test(name) && name !== 'style',
      )
      return [
        {
          types: ['link'],
          attributes: Object.fromEntries(
            attributes.map((name) => [
              name,
              {
                default: null,
                parseHTML: (element: HTMLElement) => element.getAttribute(name),
              },
            ]),
          ),
        },
      ]
    },
  })
  return [...nodes, span, linkAttributes]
}
