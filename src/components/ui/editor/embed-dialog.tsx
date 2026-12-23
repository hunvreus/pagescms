import { useId, useState } from 'react'
import { useLingui } from '@lingui/react/macro'
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogFooter,
  DialogDescription,
} from '#/components/ui/dialog'
import { providerNames } from '#/shared/embeds'
import { Button } from '#/components/ui/button'
import { Textarea } from '#/components/ui/textarea'
import type { ImagePickerContext } from './slash-command/suggestion'
import type { MarkdownHtmlPolicy } from './html-policy'
import { resolveFrame } from './frame'

export default function EmbedDialog({
  target,
  policy,
  close,
}: {
  target: ImagePickerContext
  policy: MarkdownHtmlPolicy
  close: () => void
}) {
  const { t } = useLingui()
  const errorId = useId()
  const cancel = () => {
    const { editor, range } = target
    if (!editor.isDestroyed && editor.isEditable) {
      editor.chain().focus().deleteRange(range).run()
    }
    close()
  }
  const [value, setValue] = useState('')
  const [invalid, setInvalid] = useState(false)
  const submit = () => {
    if (target.editor.isDestroyed || !target.editor.isEditable) return
    const frame = resolveFrame(value, policy)
    if (!frame) {
      setInvalid(true)
      return
    }
    target.editor
      .chain()
      .focus()
      .insertContentAt(target.range, {
        type: 'frameBlock',
        attrs: { source: frame.source },
      })
      .run()
    close()
  }
  return (
    <Dialog
      open
      onOpenChange={(open) => {
        if (!open) cancel()
      }}
    >
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{t({ message: 'Embed' })}</DialogTitle>
          <DialogDescription>
            {[
              ...(policy.embeds?.providers ?? []).map(
                (key) => providerNames[key],
              ),
              ...(policy.embeds?.domains ?? []),
            ].join(', ')}
          </DialogDescription>
        </DialogHeader>
        <Textarea
          aria-label={t({ message: 'URL or iframe' })}
          placeholder={t({ message: 'URL or iframe' })}
          value={value}
          aria-invalid={invalid}
          aria-describedby={invalid ? errorId : undefined}
          onChange={(e) => {
            setInvalid(false)
            setValue(e.target.value)
          }}
          onKeyDown={(e) => {
            if (
              e.key === 'Enter' &&
              !e.shiftKey &&
              !e.nativeEvent.isComposing
            ) {
              e.preventDefault()
              submit()
            }
          }}
        />
        {invalid ? (
          <p id={errorId} role="alert" className="text-sm text-destructive">
            {t({ message: 'Use an allowed HTTPS URL or iframe.' })}
          </p>
        ) : null}
        <DialogFooter>
          <Button type="button" variant="outline" onClick={cancel}>
            {t({ message: 'Cancel' })}
          </Button>
          <Button type="button" onClick={submit}>
            {t({ message: 'Embed' })}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
