import type { ReactNode } from 'react'

export function DropdownLoadingRow({
  children,
  label,
}: {
  children: ReactNode
  label?: string
}) {
  return (
    <div
      role="status"
      aria-label={label}
      className="px-1.5 py-1 text-sm text-muted-foreground"
    >
      {children}
    </div>
  )
}
