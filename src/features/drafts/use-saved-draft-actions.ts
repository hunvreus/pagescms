import { useLingui } from '@lingui/react/macro'
import { useQueryClient } from '@tanstack/react-query'
import { useState } from 'react'
import {
  accountIsActive,
  assertOperationAccount,
} from '#/features/pending-writes/account-operation'
import { withErrorNotification } from '#/lib/notifications'
import { downloadDraft } from './draft-session'
import { discardDraft, readDraft } from './draft-store'

export function useSavedDraftActions(account: string, key: string) {
  const { t: _t } = useLingui()
  const client = useQueryClient()
  const active = accountIsActive(client, account)
  const [confirmation, setConfirmation] = useState<{
    revision: number
    updatedAt?: number
  } | null>(null)

  async function savedDraft() {
    assertOperationAccount(client, account)
    const draft = await readDraft(key)
    assertOperationAccount(client, account)
    return draft
  }

  return {
    download() {
      void withErrorNotification(
        async () => {
          const draft = await savedDraft()
          if (!draft) throw new Error('Draft no longer exists')
          downloadDraft(draft)
        },
        _t({ message: 'Could not download this draft.' }),
        { active },
      ).catch(() => {})
    },
    confirmDiscard() {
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
    },
    dialog: {
      open: confirmation !== null,
      onOpenChange(open: boolean) {
        if (!open) setConfirmation(null)
      },
      async onDiscard() {
        if (!confirmation) return
        assertOperationAccount(client, account)
        await discardDraft(key, confirmation.revision, confirmation.updatedAt)
      },
    },
  }
}
