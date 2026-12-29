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
      <div className="flex flex-col gap-4 @min-[34.5rem]:flex-row-reverse @min-[34.5rem]:items-center @min-[34.5rem]:gap-6">
        <div
          aria-hidden="true"
          className={cn(
            'pointer-events-none h-24 w-34 shrink-0 place-items-center self-center select-none',
            'hidden @min-[34.5rem]:grid',
            showArtworkOnMobile && 'max-md:grid',
          )}
        >
          {artwork}
        </div>
        <div className="min-w-0 flex-1 wrap-anywhere">
          <h2 className="text-sm font-medium">{title}</h2>
          <div className="mt-1 mb-4 max-w-md text-sm text-balance text-muted-foreground">
            {description}
          </div>
          <div className="flex flex-wrap gap-2">{children}</div>
          {note && <p className="mt-3 text-xs text-muted-foreground">{note}</p>}
        </div>
      </div>
    </section>
  )
}
