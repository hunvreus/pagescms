// @vitest-environment jsdom
import { act } from 'react'
import { createRoot } from 'react-dom/client'
import { expect, it, vi } from 'vitest'
import { useUploadConflictDialog } from './upload-conflict-dialog'
import type { ConflictChoice } from './upload-conflicts'

it('ignores a second answer from a dialog after the queue advances', async () => {
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true)
  const root = createRoot(document.createElement('div'))
  let state!: ReturnType<typeof useUploadConflictDialog>
  function Harness() {
    state = useUploadConflictDialog()
    return null
  }
  try {
    await act(async () => root.render(<Harness />))
    const prompt = {
      filename: 'cover.jpg',
      canReplace: true,
      moreConflicts: false,
      changed: false,
    }
    let first!: Promise<ConflictChoice>
    let second!: Promise<ConflictChoice>
    act(() => {
      first = state.resolveConflict(prompt)
      second = state.resolveConflict(prompt)
    })
    const answerFirst = state.dialog!.props.choose
    act(() => {
      answerFirst({ action: 'skip' })
      answerFirst({ action: 'replace' })
    })
    await expect(first).resolves.toEqual({ action: 'skip' })
    expect(state.dialog).toBeDefined()
    act(() => {
      state.dialog!.props.choose({ action: 'keep' })
    })
    await expect(second).resolves.toEqual({ action: 'keep' })
  } finally {
    act(() => root.unmount())
    vi.unstubAllGlobals()
  }
})
