import { msg } from '@lingui/core/macro'
import type { I18n } from '@lingui/core'
import { Table, TableView } from '@tiptap/extension-table'
import { Plugin, TextSelection } from '@tiptap/pm/state'
import {
  CellSelection,
  TableMap,
  addColumn,
  addRow,
  cellAround,
  selectedRect,
} from '@tiptap/pm/tables'
import { Decoration, DecorationSet } from '@tiptap/pm/view'
import type { EditorView } from '@tiptap/pm/view'

// Resolve the table from the control, not the caret (which can be in a different table).
function append(view: EditorView, body: HTMLElement, axis: 'row' | 'column') {
  if (!view.editable || !view.dom.contains(body)) return
  const { state } = view
  const tableStart = view.posAtDOM(body, 0)
  const table = state.doc.resolve(tableStart).parent
  if (table.type.spec.tableRole !== 'table') return
  const map = TableMap.get(table)
  const rect = {
    map,
    table,
    tableStart,
    top: 0,
    left: 0,
    bottom: map.height,
    right: map.width,
  }
  const tr =
    axis === 'row'
      ? addRow(state.tr, rect, map.height)
      : addColumn(state.tr, rect, map.width)
  const next = TableMap.get(tr.doc.resolve(tableStart).parent)
  const index = axis === 'row' ? map.height * next.width : map.width
  const pos = tableStart + next.map[index] + 1
  tr.setSelection(TextSelection.near(tr.doc.resolve(pos)))
  view.dispatch(tr.scrollIntoView())
  view.focus()
}

function selectionEdges() {
  return new Plugin({
    props: {
      decorations(state) {
        const { selection } = state
        if (!(selection instanceof CellSelection)) {
          const cell = cellAround(selection.$from)
          if (!cell?.nodeAfter || !selection.empty) return null
          return DecorationSet.create(state.doc, [
            Decoration.node(cell.pos, cell.pos + cell.nodeAfter.nodeSize, {
              class: 'has-focus',
            }),
          ])
        }
        const rect = selectedRect(state)
        const decorations: Decoration[] = []
        selection.forEachCell((cell, pos) => {
          const box = rect.map.findCell(pos - rect.tableStart)
          const edges = [
            box.top === rect.top,
            box.right === rect.right,
            box.bottom === rect.bottom,
            box.left === rect.left,
          ]
            .map((edge) => (edge ? '1px' : '0'))
            .join(' ')
          decorations.push(
            Decoration.node(pos, pos + cell.nodeSize, {
              style: '--selection-edges:' + edges,
            }),
          )
        })
        return DecorationSet.create(state.doc, decorations)
      },
    },
  })
}

export function editableTable(i18n: I18n) {
  return Table.extend({
    addProseMirrorPlugins() {
      return [...(this.parent?.() ?? []), selectionEdges()]
    },
  }).configure({
    View: class extends TableView {
      constructor(...args: ConstructorParameters<typeof TableView>) {
        super(...args)
        const view = args[2]
        if (!view) return
        for (const axis of ['column', 'row'] as const) {
          const button = document.createElement('button')
          button.type = 'button'
          button.contentEditable = 'false'
          button.className = 'table-add table-add-' + axis
          button.title = i18n._(
            axis === 'column'
              ? msg({ message: 'Add column' })
              : msg({ message: 'Add row' }),
          )
          button.setAttribute('aria-label', button.title)
          button.onmousedown = (event) => event.preventDefault()
          button.onclick = () => append(view, this.contentDOM, axis)
          this.dom.appendChild(button)
        }
      }
      stopEvent(event: Event) {
        return (
          event.target instanceof Element &&
          event.target.classList.contains('table-add')
        )
      }
    },
  })
}
