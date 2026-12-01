import {
  Trans as UiTrans,
  useLingui as useUiMessages,
} from '@lingui/react/macro'
import { HugeiconsIcon } from '@hugeicons/react'
import EllipsisVertical from '@hugeicons/core-free-icons/EllipsisVerticalIcon'
import { useQueryClient } from '@tanstack/react-query'
import { useRef, useState } from 'react'
import { Button } from '#/components/ui/button'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from '#/components/ui/dropdown-menu'
import { DraftDiscardDialog } from '#/features/drafts/draft-discard-dialog'
import { downloadDraft } from '#/features/drafts/draft-session'
import { discardDraft, readDraft } from '#/features/drafts/draft-store'
import type { EntrySummary } from '#/features/drafts/draft-store'
import {
  accountIsActive,
  assertOperationAccount,
} from '#/features/pending-writes/account-operation'
import { withErrorNotification } from '#/lib/notifications'

export function OverviewDraftActions({
  entry,
  title,
}: {
  entry: EntrySummary
  title: string
}) {
  const { t: _t } = useUiMessages()
  const client = useQueryClient()
  const trigger = useRef<HTMLButtonElement>(null)
  const [confirmation, setConfirmation] = useState<{
    revision: number
    updatedAt?: number
  } | null>(null)

  async function savedDraft() {
    assertOperationAccount(client, entry.account)
    const draft = await readDraft(entry.key)
    assertOperationAccount(client, entry.account)
    return draft
  }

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
          <DropdownMenuItem
            onSelect={() => {
              void withErrorNotification(
                async () => {
                  const draft = await savedDraft()
                  if (!draft) throw new Error('Draft no longer exists')
                  downloadDraft(draft)
                },
                _t({ message: 'Could not download this draft.' }),
                { active: accountIsActive(client, entry.account) },
              ).catch(() => {})
            }}
          >
            <UiTrans>Download draft</UiTrans>
          </DropdownMenuItem>
          <DropdownMenuItem
            variant="destructive"
            onSelect={() => {
              void withErrorNotification(
                async () => {
                  const draft = await savedDraft()
                  setConfirmation({
                    revision: draft?.revision ?? 0,
                    updatedAt: draft?.summary?.updatedAt,
                  })
                },
                _t({ message: 'Could not discard this draft.' }),
                { active: accountIsActive(client, entry.account) },
              ).catch(() => {})
            }}
          >
            <UiTrans>Discard draft</UiTrans>
          </DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>
      <DraftDiscardDialog
        open={confirmation !== null}
        onOpenChange={(open) => {
          if (!open) setConfirmation(null)
        }}
        onCloseAutoFocus={(event) => {
          event.preventDefault()
          trigger.current?.focus()
        }}
        onDiscard={async () => {
          if (!confirmation) return
          assertOperationAccount(client, entry.account)
          await discardDraft(
            entry.key,
            confirmation.revision,
            confirmation.updatedAt,
          )
        }}
      />
    </>
  )
}
