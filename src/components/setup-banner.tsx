import type { ReactNode } from 'react'
import { cn } from 'cn'

export function SetupBanner({
  'aria-label': label,
  title,
  description,
  artwork,
  showArtworkOnMobile = false,
  children,
  note,
}: {
  'aria-label'?: string
  title: ReactNode
  description: ReactNode
  artwork: ReactNode
  showArtworkOnMobile?: boolean
  children: ReactNode
  note?: ReactNode
}) {
  return (
    <section
      aria-label={label}
      className="@container rounded-xl border bg-muted/30 p-4"
    >
      <div className="flex flex-col gap-4 @min-[32rem]:flex-row-reverse @min-[32rem]:items-center @min-[32rem]:gap-6">
        <div
          aria-hidden="true"
          className={cn(
            'pointer-events-none h-30 w-40 shrink-0 place-items-center self-center select-none',
            showArtworkOnMobile ? 'grid' : 'hidden @min-[32rem]:grid',
          )}
        >
          {artwork}
        </div>
        <div className="min-w-0 flex-1 wrap-anywhere">
          <h2 className="text-sm font-medium">{title}</h2>
          <div className="mt-1 mb-4 text-sm text-pretty text-muted-foreground">
            {description}
          </div>
          <div className="flex flex-wrap gap-2">{children}</div>
          {note && <p className="mt-3 text-xs text-muted-foreground">{note}</p>}
        </div>
      </div>
    </section>
  )
}
