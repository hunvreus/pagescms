import type { ReactNode } from 'react'

export function SetupBanner({
  'aria-label': label,
  title,
  description,
  artwork,
  children,
  note,
}: {
  'aria-label'?: string
  title: ReactNode
  description: ReactNode
  artwork: ReactNode
  /** @deprecated Artwork is hidden on mobile and in narrow panels. */
  showArtworkOnMobile?: boolean
  children: ReactNode
  note?: ReactNode
}) {
  return (
    <section
      aria-label={label}
      className="@container rounded-xl border bg-muted/30 p-4"
    >
      <div className="flex flex-row-reverse items-center gap-6">
        <div
          aria-hidden="true"
          className="pointer-events-none hidden h-24 w-34 shrink-0 place-items-center select-none md:@min-[34.5rem]:grid"
        >
          {artwork}
        </div>
        <div className="min-w-0 flex-1 wrap-anywhere">
          <h2 className="text-sm font-medium">{title}</h2>
          <div className="mt-1 mb-4 text-sm text-muted-foreground">
            {description}
          </div>
          <div className="flex flex-wrap gap-2">{children}</div>
          {note && <p className="mt-3 text-xs text-muted-foreground">{note}</p>}
        </div>
      </div>
    </section>
  )
}
