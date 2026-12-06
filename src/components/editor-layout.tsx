import { RepositoryContentTop } from '#/components/repository-content-top'
import type { ReactNode } from 'react'

export function EditorLayout({
  header,
  children,
  contentClassName = 'space-y-5',
}: {
  header: ReactNode
  contentClassName?: string
  children: ReactNode
}) {
  return (
    <div className="-m-4 md:-m-6">
      {header}
      <div className={`mx-auto max-w-3xl p-4 md:p-6 ${contentClassName}`}>
        <RepositoryContentTop />
        {children}
      </div>
    </div>
  )
}
