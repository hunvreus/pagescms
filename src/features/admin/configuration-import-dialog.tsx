import {
  Trans as UiTrans,
  useLingui as useUiMessages,
} from '@lingui/react/macro'
import { useState } from 'react'
import { Button } from '#/components/ui/button'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '#/components/ui/dialog'
import { Input } from '#/components/ui/input'
import { Textarea } from '#/components/ui/textarea'
import {
  importConfiguration,
  importLimit,
  exceedsImportLimit,
} from './configuration-import'

export function ConfigurationImportDialog({
  disabled,
  replace,
  onClose,
  onCloseAutoFocus,
  onImport,
}: {
  disabled: boolean
  replace: boolean
  onClose: () => void
  onCloseAutoFocus: (event: Event) => void
  onImport: (value: string) => void
}) {
  const { t: _t } = useUiMessages()
  const [input, setInput] = useState('')
  const [error, setError] = useState('')
  const [reading, setReading] = useState(false)
  const tooLarge = _t({ message: 'Choose a configuration up to 256 KiB.' })
  async function readFile(file: File) {
    setError('')
    if (file.size > importLimit) {
      setError(tooLarge)
      return
    }
    setReading(true)
    try {
      setInput(await file.text())
    } catch {
      setError(
        _t({ message: 'Could not read the file. Paste the YAML instead.' }),
      )
    } finally {
      setReading(false)
    }
  }
  function apply() {
    if (disabled || reading || !input.trim()) return
    let result: string
    try {
      result = importConfiguration(input)
    } catch (cause) {
      const message = _t({ message: 'Could not import this configuration.' })
      setError(cause instanceof Error ? message + ' ' + cause.message : message)
      return
    }
    onImport(result)
    onClose()
  }
  return (
    <Dialog
      open
      onOpenChange={(open) => {
        if (!open) onClose()
      }}
    >
      <DialogContent
        onCloseAutoFocus={onCloseAutoFocus}
        className="min-w-0 sm:max-w-lg"
      >
        <DialogHeader>
          <DialogTitle>
            <UiTrans>Import configuration</UiTrans>
          </DialogTitle>
          <DialogDescription>
            <UiTrans>
              Choose a Decap CMS or Sveltia CMS file or paste its YAML. Review
              the draft before saving.
            </UiTrans>{' '}
            <a
              href="https://pagescms.org/docs/configuration/#import"
              target="_blank"
              rel="noreferrer"
            >
              <UiTrans>Read the docs</UiTrans>
            </a>
          </DialogDescription>
        </DialogHeader>
        <div className="grid min-w-0 gap-3">
          <Input
            type="file"
            accept=".yaml,.yml"
            aria-label="config.yml"
            disabled={reading || disabled}
            onChange={(e) => {
              const file = e.target.files?.[0]
              e.target.value = ''
              if (file) void readFile(file)
            }}
          />
          <Textarea
            aria-label="YAML"
            placeholder="collections:"
            spellCheck={false}
            className="h-48 resize-y font-mono text-sm"
            value={input}
            disabled={reading || disabled}
            onChange={(e) => {
              if (exceedsImportLimit(e.target.value)) {
                setError(tooLarge)
                return
              }
              setError('')
              setInput(e.target.value)
            }}
          />
          {error && (
            <p role="alert" className="text-sm text-destructive wrap-anywhere">
              {error}
            </p>
          )}
          {replace && (
            <p className="text-sm">
              <UiTrans>
                Import replaces the entire draft, including unsaved changes.
              </UiTrans>
            </p>
          )}
        </div>
        <DialogFooter>
          <Button variant="outline" onClick={onClose}>
            <UiTrans>Cancel</UiTrans>
          </Button>
          <Button
            disabled={reading || disabled || !input.trim()}
            onClick={apply}
          >
            <UiTrans>Import</UiTrans>
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
