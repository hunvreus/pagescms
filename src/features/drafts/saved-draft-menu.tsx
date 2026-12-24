import { Trans as UiTrans, useLingui } from '@lingui/react/macro'
import { useQueryClient } from '@tanstack/react-query'
import { useRef, useState } from 'react'
import type { ReactElement } from 'react'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from '#/components/ui/dropdown-menu'
import {
  accountIsActive,
  assertOperationAccount,
} from '#/features/pending-writes/account-operation'
import { withErrorNotification } from '#/lib/notifications'
import { DraftDiscardDialog } from './draft-discard-dialog'
import { downloadDraft } from './draft-session'
import { discardDraft, readDraft } from './draft-store'

export function SavedDraftMenu({
  account,
  draftKey,
  children,
}: {
  account: string
  draftKey: string
  children: ReactElement
}) {
  const { t: _t } = useLingui()
  const client = useQueryClient()
  const active = accountIsActive(client, account)
  const trigger = useRef<HTMLButtonElement>(null)
  const [confirmation, setConfirmation] = useState<{
    revision: number
    updatedAt?: number
  } | null>(null)

  async function savedDraft() {
    assertOperationAccount(client, account)
    const draft = await readDraft(draftKey)
    assertOperationAccount(client, account)
    return draft
  }

  function download() {
    const failure = _t({ message: 'Could not download this draft.' })
    void withErrorNotification(
      async () => {
        const draft = await savedDraft()
        if (!draft) throw new Error(failure)
        downloadDraft(draft)
      },
      failure,
      { active },
    ).catch(() => {})
  }

  function confirmDiscard() {
    void withErrorNotification(
      async () => {
        const draft = await savedDraft()
        setConfirmation({
          revision: draft?.revision ?? 0,
          updatedAt: draft?.summary?.updatedAt,
        })
      },
      _t({ message: 'Could not discard this draft.' }),
      { active },
    ).catch(() => {})
  }

  return (
    <>
      <DropdownMenu modal={false}>
        <DropdownMenuTrigger asChild ref={trigger}>
          {children}
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end">
          <DropdownMenuItem onSelect={download}>
            <UiTrans>Download draft</UiTrans>
          </DropdownMenuItem>
          <DropdownMenuItem variant="destructive" onSelect={confirmDiscard}>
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
          assertOperationAccount(client, account)
          await discardDraft(
            draftKey,
            confirmation.revision,
            confirmation.updatedAt,
            true,
          )
        }}
      />
    </>
  )
}
