import { RepositoryContentTop } from '#/components/repository-content-top'
import { createContext, useContext, useState } from 'react'
import { createPortal } from 'react-dom'
import {
  RepositoryPageHeader,
  RepositoryPageTitle,
} from '#/components/repository-page-header'
import { cn } from 'cn'

import type { ReactNode } from 'react'

export function RepositoryAdminPage({
  title,
  actions,
  toolbar,
  children,
  contentWidth,
}: {
  title: string
  actions?: ReactNode
  toolbar?: ReactNode
  children: ReactNode
  contentWidth?: 'narrow' | 'wide'
}) {
  const [headerActions, setHeaderActions] = useState<HTMLDivElement | null>(
    null,
  )
  const [headerToolbar, setHeaderToolbar] = useState<HTMLDivElement | null>(
    null,
  )
  return (
    <HeaderActionsContext
      value={{ actions: headerActions, toolbar: headerToolbar }}
    >
      <div className="-m-4 md:-m-6">
        <RepositoryPageHeader
          toolbar={toolbar}
          toolbarRef={setHeaderToolbar}
          actions={
            <>
              {actions}
              <div ref={setHeaderActions} className="contents" />
            </>
          }
        >
          <RepositoryPageTitle>{title}</RepositoryPageTitle>
        </RepositoryPageHeader>
        <div className="mx-auto max-w-5xl p-4 md:p-6">
          <div
            className={cn(
              'space-y-6',
              contentWidth === 'narrow' && 'mx-auto max-w-3xl',
            )}
          >
            <RepositoryContentTop />
            {children}
          </div>
        </div>
      </div>
    </HeaderActionsContext>
  )
}

const HeaderActionsContext = createContext<{
  actions: HTMLDivElement | null
  toolbar: HTMLDivElement | null
} | null>(null)

export function RepositoryAdminHeaderActions({
  children,
  placement = 'actions',
}: {
  children: ReactNode
  placement?: 'actions' | 'toolbar'
}) {
  const target = useContext(HeaderActionsContext)?.[placement]
  return target ? createPortal(children, target) : null
}
