import { useLingui as useUiMessages } from '@lingui/react/macro'
import { useState } from 'react'
import type { MouseEvent, ReactNode } from 'react'
import { createPortal } from 'react-dom'
import {
  CellSelection,
  TableMap,
  cellAround,
  moveTableColumn,
  moveTableRow,
  rowIsHeader,
  selectedRect,
} from '@tiptap/pm/tables'
import { TextSelection } from '@tiptap/pm/state'
import type { Editor } from '@tiptap/core'
import {
  DropdownMenu,
  DropdownMenuTrigger,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuSub,
  DropdownMenuSubContent,
  DropdownMenuSubTrigger,
  DropdownMenuPortal,
} from '#/components/ui/dropdown-menu'

function tableTarget(editor: Editor, cell: Element) {
  const { view } = editor
  const $cell = cellAround(view.state.doc.resolve(view.posAtDOM(cell, 0)))
  if (!$cell) return
  const { selection } = view.state
  if (!(
    selection instanceof CellSelection &&
    cell.classList.contains('selectedCell')
  )) {
    view.dispatch(
      view.state.tr.setSelection(
        TextSelection.near(view.state.doc.resolve($cell.pos + 1)),
      ),
    )
  }
  return {
    doc: view.state.doc,
    selection: view.state.selection,
    rect: selectedRect(view.state),
    $cell,
  }
}

type Target = NonNullable<ReturnType<typeof tableTarget>>
function TableActions({ editor, target }: { editor: Editor; target: Target }) {
  const { t } = useUiMessages()
  const { rect, $cell, doc, selection } = target
  const { map, table, tableStart, top, bottom, left, right } = rect
  const header = rowIsHeader(map, table, 0) ? 1 : 0
  const simple = map.map.every(
    (pos, i) => pos !== map.map[i - 1] && pos !== map.map[i - map.width],
  )
  const oneRow = bottom === top + 1
  const oneColumn = right === left + 1
  const item = (
    label: string,
    action: () => void,
    disabled = false,
    destructive = false,
  ) => (
    <DropdownMenuItem
      disabled={disabled}
      variant={destructive ? 'destructive' : 'default'}
      onSelect={() => {
        if (
          editor.isDestroyed ||
          !editor.isEditable ||
          editor.state.doc !== doc
        )
          return
        view.focus()
        // Opening the menu can move the browser selection. Restore its target
        // only if the original document is still current.
        if (!view.state.selection.eq(selection))
          view.dispatch(view.state.tr.setSelection(selection))
        action()
      }}
    >
      {label}
    </DropdownMenuItem>
  )
  const { view } = editor
  const moveRow = (to: number) =>
    moveTableRow({ from: top, to })(view.state, view.dispatch)
  const moveColumn = (to: number) =>
    moveTableColumn({ from: left, to })(view.state, view.dispatch)
  function align(value: string) {
    const tr = view.state.tr
    for (const offset of map.cellsInRect({
      ...rect,
      top: 0,
      bottom: map.height,
    })) {
      tr.setNodeAttribute(tableStart + offset, 'align', value)
    }
    view.dispatch(tr)
  }
  function sort(direction: number) {
    const rows = table.children.slice(header)
    const collator = new Intl.Collator(undefined, {
      numeric: true,
      sensitivity: 'base',
    })
    rows.sort(
      (a, b) =>
        direction *
        collator.compare(
          a.child(left).textContent.trim(),
          b.child(left).textContent.trim(),
        ),
    )
    const start = tableStart + (header ? table.child(0).nodeSize : 0)
    const tr = view.state.tr.replaceWith(
      start,
      tableStart + table.content.size,
      rows,
    )
    const moved = rows.indexOf(table.child(top)) + header
    const next = TableMap.get(tr.doc.resolve(tableStart).parent)
    tr.setSelection(
      TextSelection.near(
        tr.doc.resolve(tableStart + next.map[moved * map.width + left] + 1),
      ),
    )
    view.dispatch(tr)
  }
  const noSort = !simple || !oneColumn || map.height - header < 2
  return (
    <>
      {item(t({ message: 'Select row' }), () =>
        view.dispatch(
          view.state.tr.setSelection(CellSelection.rowSelection($cell)),
        ),
      )}
      {item(t({ message: 'Select column' }), () =>
        view.dispatch(
          view.state.tr.setSelection(CellSelection.colSelection($cell)),
        ),
      )}
      <DropdownMenuSeparator />
      {item(
        t({ message: 'Insert row above' }),
        () => editor.commands.addRowBefore(),
        top < header,
      )}
      {item(t({ message: 'Insert row below' }), () =>
        editor.commands.addRowAfter(),
      )}
      {item(t({ message: 'Insert column left' }), () =>
        editor.commands.addColumnBefore(),
      )}
      {item(t({ message: 'Insert column right' }), () =>
        editor.commands.addColumnAfter(),
      )}
      <DropdownMenuSeparator />
      <DropdownMenuSub>
        <DropdownMenuSubTrigger>
          {t({ message: 'Move' })}
        </DropdownMenuSubTrigger>
        <DropdownMenuPortal>
          <DropdownMenuSubContent>
            {item(
              t({ message: 'Move row up' }),
              () => moveRow(top - 1),
              !simple || !oneRow || top <= header,
            )}
            {item(
              t({ message: 'Move row down' }),
              () => moveRow(top + 1),
              !simple || !oneRow || top < header || bottom === map.height,
            )}
            {item(
              t({ message: 'Move column left' }),
              () => moveColumn(left - 1),
              !simple || !oneColumn || left === 0,
            )}
            {item(
              t({ message: 'Move column right' }),
              () => moveColumn(left + 1),
              !simple || !oneColumn || right === map.width,
            )}
          </DropdownMenuSubContent>
        </DropdownMenuPortal>
      </DropdownMenuSub>
      <DropdownMenuSub>
        <DropdownMenuSubTrigger disabled={!simple}>
          {t({ message: 'Align column' })}
        </DropdownMenuSubTrigger>
        <DropdownMenuPortal>
          <DropdownMenuSubContent>
            {item(t({ message: 'Align left' }), () => align('left'))}
            {item(t({ message: 'Align center' }), () => align('center'))}
            {item(t({ message: 'Align right' }), () => align('right'))}
          </DropdownMenuSubContent>
        </DropdownMenuPortal>
      </DropdownMenuSub>
      {item(t({ message: 'Sort ascending' }), () => sort(1), noSort)}
      {item(t({ message: 'Sort descending' }), () => sort(-1), noSort)}
      <DropdownMenuSeparator />
      {item(
        t({ message: 'Delete row' }),
        () => editor.commands.deleteRow(),
        top < header || bottom - top === map.height,
        true,
      )}
      {item(
        t({ message: 'Delete column' }),
        () => editor.commands.deleteColumn(),
        right - left === map.width,
        true,
      )}
    </>
  )
}

export function TableMenu({
  editor,
  children,
}: {
  editor: Editor
  children: ReactNode
}) {
  const [menu, setMenu] = useState<{
    target: Target
    x: number
    y: number
  } | null>(null)
  function open(cell: Element, x: number, y: number) {
    if (!editor.isEditable || !editor.view.dom.contains(cell)) return false
    const target = tableTarget(editor, cell)
    if (!target) return false
    setMenu({ target, x, y })
    return true
  }
  function context(event: MouseEvent) {
    const cell =
      event.target instanceof Element && event.target.closest('td,th')
    if (cell && open(cell, event.clientX, event.clientY)) event.preventDefault()
  }
  return (
    <div
      onContextMenu={context}
      onKeyDown={(event) => {
        if (
          event.key !== 'ContextMenu' &&
          !(event.shiftKey && event.key === 'F10')
        )
          return
        const { view } = editor
        const { selection } = view.state
        const dom =
          selection instanceof CellSelection
            ? view.nodeDOM(selection.$anchorCell.pos)
            : view.domAtPos(selection.from).node
        if (!dom) return
        const cell = (
          dom instanceof Element ? dom : dom.parentElement
        )?.closest('td,th')
        if (!cell) return
        const box = cell.getBoundingClientRect()
        if (open(cell, box.left, box.bottom)) event.preventDefault()
      }}
    >
      {children}
      {menu &&
        createPortal(
          <DropdownMenu
            open
            modal={false}
            onOpenChange={(value) => {
              if (!value) setMenu(null)
            }}
          >
            <DropdownMenuTrigger asChild>
              <span
                aria-hidden="true"
                className="pointer-events-none fixed size-0"
                style={{ left: menu.x, top: menu.y }}
              />
            </DropdownMenuTrigger>
            <DropdownMenuContent
              sideOffset={0}
              collisionPadding={8}
              className="w-max min-w-44"
              onCloseAutoFocus={(event) => {
                event.preventDefault()
                if (!editor.isDestroyed) editor.view.focus()
              }}
            >
              <TableActions editor={editor} target={menu.target} />
            </DropdownMenuContent>
          </DropdownMenu>,
          document.body,
        )}
    </div>
  )
}
