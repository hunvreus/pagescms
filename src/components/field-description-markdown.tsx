import { Lexer } from 'marked'
import type { MarkedToken, Token } from 'marked'
import { memo } from 'react'
import type { ReactNode } from 'react'

import { FieldDescription } from '#/components/ui/field'

const maxMarkdownLength = 2048

function httpsLink(value: string) {
  if (!/^https:\/\//i.test(value)) return
  try {
    const url = new URL(value)
    if (url.protocol === 'https:' && !url.username && !url.password)
      return url.href
  } catch {
    return
  }
}

function renderInline(tokens: Token[], allowLinks = true): ReactNode {
  return tokens.map((item, index) => {
    // This lexer uses only Marked's built-in tokens. Keep an explicit allowlist
    // of elements and treat every other token as text, including raw HTML.
    const token = item as MarkedToken
    switch (token.type) {
      case 'escape':
        return token.text
      case 'strong':
        return (
          <strong key={index}>{renderInline(token.tokens, allowLinks)}</strong>
        )
      case 'em':
        return <em key={index}>{renderInline(token.tokens, allowLinks)}</em>
      case 'codespan':
        return <code key={index}>{token.text}</code>
      case 'link': {
        // Marked can emit link tokens inside another link's label.
        const href = allowLinks ? httpsLink(token.href) : undefined
        if (!href) return token.raw
        return (
          <a
            key={index}
            href={href}
            target="_blank"
            rel="noopener noreferrer"
            className="underline underline-offset-4 hover:text-primary"
          >
            {renderInline(token.tokens, false)}
          </a>
        )
      }
      default:
        return token.raw
    }
  })
}

function descriptionContent(description: string): ReactNode {
  if (description.length > maxMarkdownLength || !/[\\*_`[<]/.test(description))
    return description
  try {
    return renderInline(Lexer.lexInline(description, { gfm: false }))
  } catch {
    return description
  }
}

export const FieldDescriptionMarkdown = memo(function MarkdownFieldDescription({
  description,
}: {
  description: string
}) {
  return <FieldDescription>{descriptionContent(description)}</FieldDescription>
})
