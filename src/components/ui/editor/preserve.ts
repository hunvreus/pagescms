import { Node } from '@tiptap/core'
import { Tokenizer } from 'marked'
import type { MarkedExtension } from 'marked'

export type PreserveRule = 'hugo-shortcodes' | { start: string; end: string }

type Delimiter = { start: string; end: string; hugo?: boolean }

export function templateSyntax(rules: readonly PreserveRule[] = []) {
  const delimiters: Delimiter[] = rules
    .flatMap((rule): Delimiter[] =>
      rule === 'hugo-shortcodes'
        ? [
            { start: '{{<', end: '>}}', hugo: true },
            { start: '{{%', end: '%}}', hugo: true },
          ]
        : rule.start && rule.end
          ? [rule]
          : [],
    )
    .sort(
      (a, b) =>
        b.start.length - a.start.length || Number(!!b.hugo) - Number(!!a.hugo),
    )

  function endOf(source: string, offset: number, rule: Delimiter) {
    const from = offset + rule.start.length
    if (!rule.hugo) {
      const end = source.indexOf(rule.end, from)
      return end < 0 ? -1 : end + rule.end.length
    }
    if (source.startsWith('/*', from)) {
      const closing = '*/' + rule.end
      const end = source.indexOf(closing, from + 2)
      return end < 0 ? -1 : end + closing.length
    }
    let quote = ''
    for (let i = from; i < source.length; i++) {
      const ch = source.charAt(i)
      if (quote) {
        if (ch === quote) quote = ''
        else if (ch === '\\' && quote !== '`') i++
      } else if (source.startsWith(rule.end, i)) return i + rule.end.length
      else if (source.startsWith(rule.start, i)) return -1
      else if (ch === '"' || ch === "'" || ch === '`') quote = ch
    }
    return -1
  }

  function match(source: string, offset = 0) {
    for (const rule of delimiters) {
      if (!source.startsWith(rule.start, offset)) continue
      const end = endOf(source, offset, rule)
      if (end < 0) continue
      const raw = source.slice(offset, end)
      // HTML elements belong to the editor's HTML policy, including inside templates.
      const compact = rule.hugo && /^\{\{<[^\s]/.test(raw)
      if (compact && !/^\{\{<(?:\/?[a-z0-9_]|\/\*)/i.test(raw)) continue
      const checked = rule.hugo
        ? raw.slice(rule.start.length, -rule.end.length)
        : raw
      if (!/<(?:[a-z!/?]|$)/i.test(checked)) return raw
    }
    return ''
  }

  function next(source: string, from = 0) {
    let offset = -1
    for (const { start } of delimiters) {
      const pos = source.indexOf(start, from)
      if (pos >= 0 && (offset < 0 || pos < offset)) offset = pos
    }
    return offset
  }

  function* matches(source: string) {
    for (let index = next(source); index >= 0;) {
      const raw = match(source, index)
      if (raw) yield { index, raw }
      index = next(source, raw ? index + raw.length : index + 1)
    }
  }

  function replace(
    source: string,
    template: (raw: string) => string,
    surrounding = (text: string) => text,
  ) {
    let result = ''
    let pos = 0
    for (const { index, raw } of matches(source)) {
      result += surrounding(source.slice(pos, index)) + template(raw)
      pos = index + raw.length
    }
    return result + surrounding(source.slice(pos))
  }

  function mask(source: string) {
    let prefix = 'PCMSPRESERVED'
    while (source.includes(prefix)) prefix += 'X'
    const values: string[] = []
    const masked = replace(
      source,
      (raw) => prefix + (values.push(raw) - 1) + 'Z',
    )
    const pattern = new RegExp(prefix + '(\\d+)Z', 'g')
    const restore = (text: string) =>
      text.replace(pattern, (key, id: string) => values[Number(id)] ?? key)
    return { masked, prefix, restore }
  }

  function transformAround(
    source: string,
    transform: (text: string, marker?: string) => string,
  ) {
    if (next(source) < 0) return transform(source)
    const { masked, prefix, restore } = mask(source)
    return restore(transform(masked, prefix))
  }

  return {
    enabled: !!delimiters.length,
    mask,
    match,
    matches,
    next,
    replace,
    transformAround,
  }
}
type Syntax = ReturnType<typeof templateSyntax>

/** Let Marked parse normal labels and titles while template arguments in URLs are opaque. */
export function templateLinks(syntax: Syntax): MarkedExtension {
  return {
    tokenizer: {
      link(source) {
        if (!/^!?\[/.test(source) || !source.includes('](')) return false
        const end = source.indexOf('\n\n')
        const input = end < 0 ? source : source.slice(0, end)
        if (syntax.next(input) < 0) return false
        const { masked, prefix, restore } = syntax.mask(input)
        const [, label = '', url = ''] = this.rules.inline.link.exec(masked) ?? []
        if (!url.includes(prefix)) return false

        // Marked tokenizes the label recursively, so give it the original label.
        const labelEnd = (input.startsWith('!') ? 2 : 1) + label.length
        const token = Tokenizer.prototype.link.call(
          this,
          restore(masked.slice(0, labelEnd)) + masked.slice(labelEnd),
        )
        if (!token) return false
        token.href = restore(token.href)
        token.raw = restore(token.raw)
        if (token.title) token.title = restore(token.title)
        return token
      },
    },
  }
}

// A compact Hugo opener can also be an HTML tag. Keep the Hugo meaning
// without emitting active markup when the saved field is rendered directly.
function templateText(raw: string) {
  const compact = /^\{\{<\/?([a-z][^\s/>]*)/i.exec(raw)
  if (!compact) return raw
  const name = compact.at(1) ?? ''
  if (/^[a-z][a-z0-9]*$/i.test(name) && typeof document !== 'undefined') {
    const probe = document.createElement('template')
    probe.innerHTML = '<' + name + '>'
    if (
      probe.content.firstElementChild instanceof HTMLUnknownElement &&
      !/[=>]/.test(raw.slice(compact[0].length, -3))
    )
      return raw
  }
  return '{{< ' + raw.slice(3)
}

export function templateExtensions(syntax: Syntax) {
  if (!syntax.enabled) return []
  return [true, false].map((block) => {
    const name = block ? 'templateBlock' : 'templateInline'
    return Node.create({
      name,
      group: block ? 'block' : 'inline',
      inline: !block,
      atom: true,
      addAttributes: () => ({ source: { default: '', rendered: false } }),
      parseHTML: () => [
        {
          priority: 100,
          tag: (block ? 'pre' : 'code') + '[data-editor-template]',
          getAttrs: (el) => {
            const source = el.textContent
            return source && syntax.match(source) === source
              ? { source }
              : false
          },
        },
      ],
      renderHTML: ({ node }) => [
        block ? 'pre' : 'code',
        { 'data-editor-template': '' },
        String(node.attrs['source']),
      ],
      markdownTokenizer: {
        name,
        level: block ? 'block' : 'inline',
        start: (src) => {
          if (!block) return syntax.next(src)
          for (
            let pos = syntax.next(src);
            pos >= 0;
            pos = syntax.next(src, pos + 1)
          ) {
            if (pos === 0 || src[pos - 1] === '\n') return pos
          }
          return -1
        },
        tokenize: (src) => {
          const raw = syntax.match(src)
          if (!raw || (block && !/^[ \t]*(?:\n|$)/.test(src.slice(raw.length))))
            return undefined
          return { type: name, raw, text: raw }
        },
      },
      parseMarkdown: (token) => ({ type: name, attrs: { source: token.raw } }),
      renderMarkdown: (node) =>
        templateText(String(node.attrs?.['source'] ?? '')),
    })
  })
}

const escapeHtml = (text: string) =>
  text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;')

export function prepareTemplateHtml(
  html: string,
  syntax: Syntax,
  sanitize: (html: string) => string,
) {
  if (typeof document === 'undefined' || syntax.next(html) < 0)
    return sanitize(html)
  const template = document.createElement('template')
  // Quote template text before parsing attributes, then apply the normal HTML policy.
  template.innerHTML = sanitize(syntax.replace(html, escapeHtml))
  const walker = document.createTreeWalker(
    template.content,
    NodeFilter.SHOW_TEXT,
  )
  const texts: Text[] = []
  while (walker.nextNode()) texts.push(walker.currentNode as Text)
  for (const text of texts) {
    if (
      text.parentElement?.closest('pre, code, svg') ||
      syntax.next(text.data) < 0
    )
      continue
    const fragment = document.createDocumentFragment()
    let pos = 0
    for (const { index, raw } of syntax.matches(text.data)) {
      fragment.append(text.data.slice(pos, index))
      const block =
        text.parentNode === template.content && text.data.trim() === raw
      const atom = document.createElement(block ? 'pre' : 'code')
      atom.dataset['editorTemplate'] = ''
      atom.textContent = raw
      fragment.append(atom)
      pos = index + raw.length
    }
    fragment.append(text.data.slice(pos))
    text.replaceWith(fragment)
  }
  return template.innerHTML
}

/** Serialize literal text only from validated template nodes. Other DOM stays escaped. */
export function serializeTemplateHtml(container: HTMLElement, syntax: Syntax) {
  if (!syntax.enabled) return container.innerHTML
  let prefix = 'PCMSHTML'
  const initial = container.innerHTML
  while (initial.includes(prefix)) prefix += 'X'
  const values: string[] = []
  const marker = (value: string) => prefix + (values.push(value) - 1) + 'Z'
  for (const atom of container.querySelectorAll(
    'pre[data-editor-template], code[data-editor-template]',
  )) {
    const raw = atom.textContent
    if (raw && syntax.match(raw) === raw)
      atom.replaceWith(marker(templateText(raw)))
  }
  // Restore template URLs after DOM serialization so Hugo argument quotes survive.
  for (const element of container.querySelectorAll('a[href], img[src]')) {
    const attribute = element.tagName === 'IMG' ? 'src' : 'href'
    const url = element.getAttribute(attribute)!
    if (syntax.next(url) < 0) continue
    const quote = url.includes('"') && !url.includes("'") ? "'" : '"'
    const encoded = syntax.replace(
      url,
      // Keep our own attribute escapes stable when the field is reopened.
      (raw) => raw.replace(/&(?!amp;|quot;|#39;)/g, '&amp;'),
      escapeHtml,
    )
    const safe = encoded.replaceAll(quote, quote === '"' ? '&quot;' : '&#39;')
    element.setAttribute(attribute, marker(quote + safe + quote))
  }
  return container.innerHTML.replace(
    new RegExp(`\\b(href|src)="${prefix}(\\d+)Z"|${prefix}(\\d+)Z`, 'g'),
    (
      original,
      attribute: string | undefined,
      attrId: string,
      textId: string,
    ) =>
      attribute
        ? attribute + '=' + values[Number(attrId)]
        : (values[Number(textId)] ?? original),
  )
}
