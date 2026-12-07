import { Trans } from '@lingui/react/macro'
import { useEffect, useRef, useState } from 'react'
import { Button } from '#/components/ui/button'
import { Checkbox } from '#/components/ui/checkbox'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '#/components/ui/dialog'
import type { ConflictChoice, ConflictPrompt } from './upload-conflicts'

type Pending = ConflictPrompt & { resolve: (choice: ConflictChoice) => void }

export function useUploadConflictDialog() {
  const queue = useRef<Pending[]>([])
  const mounted = useRef(false)
  const [prompt, setPrompt] = useState<Pending>()
  useEffect(() => {
    mounted.current = true
    return () => {
      mounted.current = false
      for (const item of queue.current.splice(0))
        item.resolve({ action: 'stop' })
    }
  }, [])
  function resolveConflict(input: ConflictPrompt): Promise<ConflictChoice> {
    if (!mounted.current) return Promise.resolve({ action: 'stop' })
    return new Promise((resolve) => {
      queue.current.push({ ...input, resolve })
      setPrompt(queue.current[0])
    })
  }
  function choose(choice: ConflictChoice) {
    if (!prompt || queue.current[0] !== prompt) return
    queue.current.shift()
    prompt.resolve(choice)
    setPrompt(queue.current[0])
  }
  return {
    resolveConflict,
    dialog: prompt && <UploadConflictDialog prompt={prompt} choose={choose} />,
  }
}

function UploadConflictDialog({
  prompt,
  choose,
}: {
  prompt: Pending
  choose: (choice: ConflictChoice) => void
}) {
  const [all, setAll] = useState(false)
  const { filename, changed, canReplace, moreConflicts, missing } = prompt
  function select(action: ConflictChoice['action']) {
    choose({ action, all: all && moreConflicts })
    setAll(false)
  }
  return (
    <Dialog
      open
      onOpenChange={(open) => {
        if (!open) select('stop')
      }}
    >
      <DialogContent showCloseButton={false} className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>
            {missing ? (
              <Trans>“{filename}” was deleted</Trans>
            ) : (
              <Trans>“{filename}” already exists</Trans>
            )}
          </DialogTitle>
          <DialogDescription>
            {missing ? (
              <Trans>
                This file was deleted before your replacement finished. Upload
                it anyway to recreate the file, save it with a new name, or skip
                it.
              </Trans>
            ) : changed ? (
              <Trans>
                The file changed while you were uploading. Choose what to do
                with this version.
              </Trans>
            ) : (
              <Trans>
                Keep both to give the upload a numbered name, or skip this file.
              </Trans>
            )}
          </DialogDescription>
        </DialogHeader>
        {moreConflicts && (
          <label className="flex items-center gap-2">
            <Checkbox
              checked={all}
              onCheckedChange={(value) => setAll(value === true)}
            />
            <Trans>Apply to All</Trans>
          </label>
        )}
        <DialogFooter>
          <Button
            type="button"
            variant="outline"
            onClick={() => select('stop')}
          >
            <Trans>Stop</Trans>
          </Button>
          <Button
            type="button"
            variant="outline"
            onClick={() => select('skip')}
          >
            <Trans>Skip</Trans>
          </Button>
          {missing ? (
            <Button
              type="button"
              variant="outline"
              onClick={() => select('recreate')}
            >
              <Trans>Upload anyway</Trans>
            </Button>
          ) : (
            canReplace && (
              <Button
                type="button"
                variant="outline"
                onClick={() => select('replace')}
              >
                <Trans>Replace</Trans>
              </Button>
            )
          )}
          <Button type="button" onClick={() => select('keep')}>
            <Trans>Keep Both</Trans>
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
