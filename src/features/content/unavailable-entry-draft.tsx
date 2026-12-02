import { Trans as UiTrans } from '@lingui/react/macro'
import { useQuery } from '@tanstack/react-query'
import { useEffect, useRef } from 'react'
import { authenticationQueryOptions } from '#/client/queries/session'
import { Button } from '#/components/ui/button'
import { DraftDiscardDialog } from '#/features/drafts/draft-discard-dialog'
import { contentDraftKey, readDraft } from '#/features/drafts/draft-store'
import type { DraftTarget } from '#/features/drafts/draft-store'
import { useSavedDraftActions } from '#/features/drafts/use-saved-draft-actions'

export function UnavailableEntryDraft({
  coordinates,
}: {
  coordinates: DraftTarget & { source?: string }
}) {
  const { data: auth } = useQuery({
    ...authenticationQueryOptions(),
    enabled: false,
  })
  const account = auth?.user?.id
  const key =
    account && coordinates.source && coordinates.repoId && coordinates.path
      ? contentDraftKey(account, coordinates.source, coordinates)
      : undefined
  const { data: draft, refetch } = useQuery({
    queryKey: ['pagescms', 'unavailable-entry-draft', key],
    queryFn: async () => (key ? ((await readDraft(key)) ?? null) : null),
    enabled: key !== undefined,
    retry: false,
    refetchOnWindowFocus: false,
  })
  useEffect(() => {
    if (!key) return
    const refresh = () => void refetch()
    window.addEventListener('pagescms:drafts', refresh)
    window.addEventListener('focus', refresh)
    return () => {
      window.removeEventListener('pagescms:drafts', refresh)
      window.removeEventListener('focus', refresh)
    }
  }, [key, refetch])
  if (!account || !key || !draft) return null
  return (
    <DraftRecovery
      key={key}
      account={account}
      draftKey={key}
      title={draft.summary?.title}
    />
  )
}

function DraftRecovery({
  account,
  draftKey,
  title,
}: {
  account: string
  draftKey: string
  title?: string
}) {
  const actions = useSavedDraftActions(account, draftKey)
  const discard = useRef<HTMLButtonElement>(null)
  return (
    <section className="w-full min-w-0 space-y-2">
      <h2 className="font-medium">
        <UiTrans>Local draft</UiTrans>
      </h2>
      {title ? <p className="wrap-anywhere">{title}</p> : null}
      <p className="text-muted-foreground">
        <UiTrans>These changes haven’t been saved to your project.</UiTrans>
      </p>
      <div className="flex flex-wrap justify-center gap-2">
        <Button size="sm" onClick={actions.download}>
          <UiTrans>Download draft</UiTrans>
        </Button>
        <Button
          ref={discard}
          size="sm"
          variant="destructive"
          onClick={actions.confirmDiscard}
        >
          <UiTrans>Discard draft</UiTrans>
        </Button>
      </div>
      <DraftDiscardDialog
        {...actions.dialog}
        onCloseAutoFocus={(event) => {
          event.preventDefault()
          discard.current?.focus()
        }}
      />
    </section>
  )
}
