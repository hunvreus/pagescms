import {
  useLingui as useUiMessages,
  Trans as UiTrans,
} from '@lingui/react/macro'

import { useEffect, useRef, useState } from 'react'

import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '#/components/ui/dialog'
import { RepositoryHeaderNavigation } from '#/components/repository-page-header'
import { Button } from '#/components/ui/button'

import { addMediaPaths, updateMediaPaths } from './media-selection'
import { MediaBrowser } from './media-browser'

import type { MediaCoordinates } from './media-browser'
import type { MediaFieldTarget } from './media-upload'

export function MediaPickerDialog({
  coordinates,
  description,
  extensions,
  maxsize,
  field,
  initialPath,
  open,
  selected = [],
  selectionLimit = 1,
  title,
  onFileChanged,
  onOpenChange,
  onSelect,
  onSelectMany,
}: {
  coordinates: MediaCoordinates
  description?: string
  extensions?: string[]
  maxsize?: number
  field?: MediaFieldTarget
  initialPath: string
  open: boolean
  selected?: string[]
  selectionLimit?: number
  title: string
  onFileChanged?: (previous: string, next?: string) => void
  onOpenChange: (open: boolean) => void
  onSelect: (path: string) => void
  onSelectMany?: (paths: string[]) => void
}) {
  const [path, setPath] = useState(initialPath)
  const [draftSelected, setDraftSelected] = useState<string[]>([])
  const wasOpen = useRef(false)

  useEffect(() => {
    const opening = open && !wasOpen.current
    wasOpen.current = open
    if (!opening) return
    setPath(initialPath)
    setDraftSelected(selected)
  }, [initialPath, open, selected])

  function toggleSelection(selectedPath: string) {
    setDraftSelected((current) => {
      if (current.includes(selectedPath))
        return current.filter((value) => value !== selectedPath)
      return addMediaPaths(current, [selectedPath], selectionLimit)
    })
  }

  function includeUploaded(paths: string[]) {
    setDraftSelected((current) => addMediaPaths(current, paths, selectionLimit))
  }

  function submit() {
    if (!draftSelected.length) return
    if (onSelectMany) onSelectMany(draftSelected)
    else if (draftSelected[0]) onSelect(draftSelected[0])
    onOpenChange(false)
  }

  const { t: defaultT } = useUiMessages()
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="h-[calc(100dvh-2rem)] w-[calc(100vw-2rem)] grid-rows-[auto_minmax(0,1fr)_auto] overflow-hidden sm:h-[calc(100dvh-6rem)] sm:w-[calc(100vw-6rem)] sm:max-w-screen-xl">
        <DialogHeader>
          <DialogTitle>{title}</DialogTitle>
          <DialogDescription className="sr-only">
            {description ??
              defaultT({
                message: 'Select existing media or upload new files.',
              })}
          </DialogDescription>
        </DialogHeader>
        <RepositoryHeaderNavigation.Provider value={null}>
          <MediaBrowser
            coordinates={coordinates}
            extensions={extensions}
            maxsize={maxsize}
            field={field}
            path={path}
            selected={draftSelected}
            selectionLimit={selectionLimit}
            variant="embedded"
            onPathChange={setPath}
            onFileChanged={(previous, next) => {
              // Library writes persist even if the user cancels the picker.
              onFileChanged?.(previous, next)
              setDraftSelected((current) =>
                updateMediaPaths(current, previous, next),
              )
            }}
            onClearSelection={(paths) =>
              setDraftSelected((current) =>
                paths ? current.filter((filePath) => !paths.has(filePath)) : [],
              )
            }
            onSelect={toggleSelection}
            onSelectMany={includeUploaded}
          />
        </RepositoryHeaderNavigation.Provider>
        <DialogFooter className="flex-row items-center justify-end">
          <Button disabled={!draftSelected.length} onClick={submit}>
            <UiTrans>Select</UiTrans>
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
