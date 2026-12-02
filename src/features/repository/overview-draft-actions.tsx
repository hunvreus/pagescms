import { useLingui as useUiMessages } from '@lingui/react/macro'
import { HugeiconsIcon } from '@hugeicons/react'
import EllipsisVertical from '@hugeicons/core-free-icons/EllipsisVerticalIcon'
import { Button } from '#/components/ui/button'
import type { EntrySummary } from '#/features/drafts/draft-store'
import { SavedDraftMenu } from '#/features/drafts/saved-draft-menu'

export function OverviewDraftActions({
  entry,
  title,
}: {
  entry: EntrySummary
  title: string
}) {
  const { t: _t } = useUiMessages()
  return (
    <SavedDraftMenu account={entry.account} draftKey={entry.key}>
      <Button
        type="button"
        size="icon-sm"
        variant="ghost"
        aria-label={_t({ message: `Actions for ${title}` })}
      >
        <HugeiconsIcon aria-hidden="true" icon={EllipsisVertical} />
      </Button>
    </SavedDraftMenu>
  )
}
