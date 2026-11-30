import {
  Trans as UiTrans,
  useLingui as useUiMessages,
} from '@lingui/react/macro'
import { Button } from '#/components/ui/button'

export function TablePager({
  labelId,
  total,
  shown,
  pageSize,
  page,
  pages,
  onPage,
}: {
  labelId: string
  total: number
  shown: number
  pageSize: number
  page: number
  pages: number
  onPage: (page: number) => void
}) {
  const { t: _t } = useUiMessages()
  if (!total || pages <= 1) return null
  const start = (page - 1) * pageSize + 1
  const countText = shown
    ? _t({ message: `Showing ${start} to ${start + shown - 1} of ${total}` })
    : _t({ message: `Showing 0 of ${total}` })
  return (
    <nav
      aria-labelledby={labelId}
      className="flex flex-wrap items-center justify-between gap-3 text-sm"
    >
      <p
        aria-live="polite"
        aria-atomic="true"
        className="text-[0.8rem] text-muted-foreground"
      >
        {countText}
      </p>
      <div className="flex items-center gap-2">
        <Button
          type="button"
          variant="outline"
          disabled={page <= 1}
          onClick={() => onPage(page - 1)}
        >
          <UiTrans>Previous</UiTrans>
        </Button>
        <Button
          type="button"
          variant="outline"
          disabled={page >= pages}
          onClick={() => onPage(page + 1)}
        >
          <UiTrans>Next</UiTrans>
        </Button>
      </div>
    </nav>
  )
}
