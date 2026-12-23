import type { Editor } from '@tiptap/core'
import type { I18n } from '@lingui/core'
import { msg } from '@lingui/core/macro'
import tippy from 'tippy.js'
import type { MarkdownHtmlPolicy } from './html-policy'
import { canInsertFrame, resolveFrame, singleFrame } from './frame'

export function pasteEmbed(
  editor: Editor,
  event: ClipboardEvent,
  policy: MarkdownHtmlPolicy | undefined,
  i18n: I18n,
) {
  const clipboard = event.clipboardData
  if (
    !clipboard ||
    clipboard.files.length ||
    editor.isActive('codeBlock') ||
    editor.isActive('code')
  )
    return false
  const { state, view } = editor
  const { selection, schema } = state
  const text = clipboard.getData('text/plain').trim()
  const html = clipboard
    .getData('text/html')
    .trim()
    .replace(/^<!--StartFragment-->|<!--EndFragment-->$/g, '')
    .trim()
  const raw = singleFrame(text) ? text : singleFrame(html) ? html : text
  const iframe = Boolean(singleFrame(raw))
  const frame = resolveFrame(raw, policy)
  if (!iframe && !frame) return false
  if (
    !selection.empty ||
    selection.$from.parent.content.size ||
    !canInsertFrame(editor)
  ) {
    if (!iframe) return false
    const codeMark = schema.marks['code']
    view.dispatch(
      state.tr
        .replaceSelectionWith(schema.text(raw, [codeMark.create()]), false)
        .removeStoredMark(codeMark),
    )
    return true
  }
  const from = selection.$from.before()
  if (iframe) {
    const code = schema.nodes['codeBlock']
    view.dispatch(
      state.tr
        .replaceSelectionWith(
          code.create({ language: 'html' }, schema.text(raw)),
        )
        .scrollIntoView(),
    )
  } else {
    const link = schema.marks['link']
    view.dispatch(
      state.tr
        .replaceSelectionWith(
          schema.text(raw, [link.create({ href: raw })]),
          false,
        )
        .removeStoredMark(link)
        .scrollIntoView(),
    )
  }
  if (!frame) return true
  const doc = editor.state.doc
  const block = doc.nodeAt(from)
  if (!block || block.textContent !== raw) return true
  const menu = document.createElement('div')
  menu.className =
    'flex min-w-40 flex-col rounded-lg border bg-popover p-1 text-sm text-popover-foreground shadow-md'
  const saved = editor.state.selection
  menu.setAttribute('role', 'group')
  menu.setAttribute('aria-label', i18n._(msg({ message: 'Embed' })))
  const announcement = document.createElement('span')
  announcement.className = 'sr-only'
  announcement.setAttribute('role', 'status')
  menu.appendChild(announcement)
  const container =
    view.dom.closest<HTMLElement>(
      'dialog, [role="dialog"], [role="alertdialog"]',
    ) ?? document.body
  const popup = tippy(container, {
    content: menu,
    trigger: 'manual',
    interactive: true,
    placement: 'bottom-start',
    appendTo: () => container,
    getReferenceClientRect: () => {
      const rect = view.coordsAtPos(saved.from)
      return new DOMRect(rect.left, rect.top, 0, rect.bottom - rect.top)
    },
    onMount() {
      announcement.textContent = i18n._(
        msg({ message: 'Embed available. Press Down Arrow to choose.' }),
      )
    },
    onHidden: () => dismiss(),
  })
  function reposition() {
    void popup.popperInstance?.update()
  }
  function dismiss() {
    document.removeEventListener('scroll', reposition, true)
    editor.off('transaction', changed)
    editor.off('destroy', dismiss)
    window.removeEventListener('keydown', navigate, true)
    document.removeEventListener('focusin', checkFocus)
    if (!popup.state.isDestroyed) popup.destroy()
  }
  function changed() {
    if (
      editor.state.doc !== doc ||
      !editor.isEditable ||
      !editor.state.selection.eq(saved)
    )
      dismiss()
  }
  function checkFocus() {
    if (
      !view.dom.contains(document.activeElement) &&
      !menu.contains(document.activeElement)
    ) {
      dismiss()
      return false
    }
    return true
  }
  function navigate(e: KeyboardEvent) {
    if (!checkFocus()) return
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      e.preventDefault()
      const items = Array.from(menu.querySelectorAll('button'))
      const index = items.findIndex((item) => item === document.activeElement)
      const next =
        e.key === 'ArrowDown'
          ? index + 1
          : index < 0
            ? items.length - 1
            : index - 1
      items[(next + items.length) % items.length]?.focus({
        preventScroll: true,
      })
      return
    }
    if (e.key === 'Escape') {
      // Dismiss only the paste menu, before dialog handlers on document.
      e.preventDefault()
      e.stopPropagation()
      dismiss()
      view.focus()
    }
  }
  for (const insert of [true, false]) {
    const button = document.createElement('button')
    button.type = 'button'
    button.className =
      'rounded-md px-2 py-1.5 text-left hover:bg-accent focus:bg-accent'
    button.textContent = insert
      ? i18n._(msg({ message: 'Embed' }))
      : iframe
        ? i18n._(msg({ message: 'Code block' }))
        : i18n._(msg({ message: 'Link' }))
    button.onclick = () => {
      dismiss()
      if (insert && editor.state.doc === doc && editor.isEditable)
        editor
          .chain()
          .focus()
          .insertContentAt(
            { from, to: from + block.nodeSize },
            { type: 'frameBlock', attrs: { source: frame.source } },
          )
          .run()
      else view.focus()
    }
    menu.appendChild(button)
  }
  editor.on('transaction', changed)
  editor.on('destroy', dismiss)
  window.addEventListener('keydown', navigate, true)
  document.addEventListener('focusin', checkFocus)
  document.addEventListener('scroll', reposition, true)
  popup.show()
  return true
}
