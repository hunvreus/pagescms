import { Node } from '@tiptap/core'
import Blockquote from '@tiptap/extension-blockquote'

const alertLine =
  /^ {0,3}>[ \t]?\[!(NOTE|TIP|IMPORTANT|WARNING|CAUTION)\][ \t]*(?=\n|$)/

export const GithubAlertMarker = Node.create({
  name: 'githubAlertMarker',
  group: 'inline',
  inline: true,
  atom: true,
  addAttributes: () => ({ kind: { default: 'NOTE', rendered: false } }),
  renderHTML: ({ node }) => ['span', {}, `[!${node.attrs['kind']}]`],
  renderText: ({ node }) => `[!${node.attrs['kind']}]`,
  parseMarkdown: (token) => ({
    type: 'githubAlertMarker',
    attrs: { kind: token['kind'] },
  }),
  renderMarkdown: (node) => `[!${node.attrs?.['kind']}]`,
})

export const MarkdownBlockquote = Blockquote.extend({
  parseMarkdown(token, helpers) {
    const kind = alertLine.exec(token.raw ?? '')?.[1]
    const children = token.tokens ?? []
    const first = children.at(0)
    const marker = `[!${kind}]`
    if (!kind || !first?.text?.startsWith(marker) || !helpers.tokenizeInline) {
      return Blockquote.config.parseMarkdown?.(token, helpers) ?? []
    }

    // Recognize the marker before inline parsing loses the distinction between
    // literal escaped brackets and an alert. The rest uses the normal quote parser.
    const tokens = [
      { type: 'githubAlertMarker', kind },
      ...helpers.tokenizeInline(first.text.slice(marker.length)),
    ]
    return (
      Blockquote.config.parseMarkdown?.(
        { ...token, tokens: [{ ...first, tokens }, ...children.slice(1)] },
        helpers,
      ) ?? []
    )
  },
})
