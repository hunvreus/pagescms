import {
  Trans as UiTrans,
  useLingui as useUiMessages,
} from '@lingui/react/macro'
import { HugeiconsIcon } from '@hugeicons/react'
import EllipsisVertical from '@hugeicons/core-free-icons/EllipsisVerticalIcon'
import { useRef } from 'react'
import { Button } from '#/components/ui/button'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from '#/components/ui/dropdown-menu'
import { DraftDiscardDialog } from '#/features/drafts/draft-discard-dialog'
import type { EntrySummary } from '#/features/drafts/draft-store'
import { useSavedDraftActions } from '#/features/drafts/use-saved-draft-actions'

export function OverviewDraftActions({
  entry,
  title,
}: {
  entry: EntrySummary
  title: string
}) {
  const { t: _t } = useUiMessages()
  const trigger = useRef<HTMLButtonElement>(null)
  const actions = useSavedDraftActions(entry.account, entry.key)

  return (
    <>
      <DropdownMenu modal={false}>
        <DropdownMenuTrigger asChild>
          <Button
            ref={trigger}
            type="button"
            size="icon-sm"
            variant="ghost"
            aria-label={_t({ message: `Actions for ${title}` })}
          >
            <HugeiconsIcon aria-hidden="true" icon={EllipsisVertical} />
          </Button>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end">
          <DropdownMenuItem onSelect={actions.download}>
            <UiTrans>Download draft</UiTrans>
          </DropdownMenuItem>
          <DropdownMenuItem
            variant="destructive"
            onSelect={actions.confirmDiscard}
          >
            <UiTrans>Discard draft</UiTrans>
          </DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>
      <DraftDiscardDialog
        {...actions.dialog}
        onCloseAutoFocus={(event) => {
          event.preventDefault()
          trigger.current?.focus()
        }}
      />
    </>
  )
}
