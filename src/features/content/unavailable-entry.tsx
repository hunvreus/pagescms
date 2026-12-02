import { Trans as UiTrans } from '@lingui/react/macro'
import ChevronDown from '@hugeicons/core-free-icons/ArrowDown01Icon'
import { HugeiconsIcon } from '@hugeicons/react'
import { useQuery } from '@tanstack/react-query'
import { useEffect } from 'react'
import { authenticationQueryOptions } from '#/client/queries/session'
import { Button } from '#/components/ui/button'
import { contentDraftKey, readDraft } from '#/features/drafts/draft-store'
import type { DraftTarget } from '#/features/drafts/draft-store'
import { SavedDraftMenu } from '#/features/drafts/saved-draft-menu'
import { RepositoryNotFound } from '#/features/repository/repository-route-state'

export function UnavailableEntry({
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
  const { data: hasDraft, refetch } = useQuery({
    queryKey: ['pagescms', 'unavailable-entry-draft', key],
    queryFn: async () => (key ? Boolean(await readDraft(key)) : false),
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
  if (!account || !key || !hasDraft) return <RepositoryNotFound />
  return (
    <RepositoryNotFound
      description={
        <UiTrans>
          This page may have been moved or deleted. You still have a draft in
          this browser.
        </UiTrans>
      }
      actions={
        <SavedDraftMenu key={key} account={account} draftKey={key}>
          <Button type="button" size="sm" variant="outline">
            <UiTrans>Draft</UiTrans>
            <HugeiconsIcon
              aria-hidden="true"
              data-icon="inline-end"
              icon={ChevronDown}
            />
          </Button>
        </SavedDraftMenu>
      }
    />
  )
}
