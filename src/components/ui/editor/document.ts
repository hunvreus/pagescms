import { serializeFrames } from './frame'
import { serializeTemplateHtml } from './preserve'
import type { templateSyntax } from './preserve'
import { DOMSerializer } from '@tiptap/pm/model'
import type { Editor } from '@tiptap/core'

/** Run document normalization before painting, without creating an edit or undo step. */
export function initializeEditorDocument(editor: Editor) {
  editor.view.dispatch(
    editor.state.tr
      .setMeta('preventUpdate', true)
      .setMeta('addToHistory', false),
  )
}

/** Serialize in an inactive document so image references cannot initiate downloads. */
export function serializeEditorHtml(
  editor: Editor,
  syntax?: ReturnType<typeof templateSyntax>,
) {
  const inert = document.implementation.createHTMLDocument()
  const container = inert.createElement('div')
  container.appendChild(
    DOMSerializer.fromSchema(editor.schema).serializeFragment(
      editor.state.doc.content,
      { document: inert },
    ),
  )
  return serializeFrames(container, () =>
    syntax ? serializeTemplateHtml(container, syntax) : container.innerHTML,
  )
}
