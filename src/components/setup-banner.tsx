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
      className="@container relative isolate overflow-hidden rounded-xl border bg-muted/30 p-4"
    >
      <div
        aria-hidden="true"
        className={cn(
          'pointer-events-none absolute top-1/2 right-3 -z-10 w-48 origin-right -translate-y-1/2 place-items-center select-none @min-[30rem]:right-4 @min-[30rem]:scale-75 @min-[38rem]:right-5 @min-[38rem]:scale-100',
          showArtworkOnMobile ? 'grid scale-55' : 'hidden @min-[30rem]:grid',
        )}
      >
        {artwork}
      </div>
      <div className="@min-[30rem]:mr-40 @min-[38rem]:mr-52">
        <div className={showArtworkOnMobile ? '@max-[30rem]:mr-26' : undefined}>
          <h2 className="text-sm font-medium">{title}</h2>
          <div className="mt-1 mb-4 text-sm text-pretty text-muted-foreground">
            {description}
          </div>
        </div>
        <div className="flex flex-wrap gap-2">{children}</div>
        {note && <p className="mt-3 text-xs text-muted-foreground">{note}</p>}
      </div>
    </section>
  )
}
