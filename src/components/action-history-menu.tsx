import { useRef, useState } from 'react'
import type { ReactElement, ReactNode } from 'react'
import { DropdownLoadingRow } from './dropdown-loading-row'
import { Trans, useLingui } from '@lingui/react/macro'
import { Link } from '@tanstack/react-router'
import { useQuery } from '@tanstack/react-query'
import { HugeiconsIcon } from '@hugeicons/react'
import MoreVertical from '@hugeicons/core-free-icons/MoreVerticalIcon'
import { getRecentActionRuns } from '#/client/api/actions'
import { queryKeys } from '#/client/queries/keys'
import { relativeTime } from '#/features/dashboard/relative-time'
import { ActionRunStatus } from '#/features/admin/action-run-status'
import { Button } from './ui/button'
import { SidebarMenuAction } from './ui/sidebar'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuPortal,
  DropdownMenuSub,
  DropdownMenuSubTrigger,
  DropdownMenuSubContent,
  DropdownMenuTrigger,
} from './ui/dropdown-menu'

type Props = {
  request: Parameters<typeof getRecentActionRuns>[0]
  label: string
  viewAll: boolean
  layout: 'sidebar' | 'inline' | 'header'
  runItem?: ReactElement
}

function RecentRuns({ request, viewAll }: Pick<Props, 'request' | 'viewAll'>) {
  const { i18n, t } = useLingui()
  const history = useQuery({
    queryKey: [
      ...queryKeys.branch(request),
      'recent-action-runs',
      request.actionName,
      request.type,
      request.name,
      request.path,
    ],
    queryFn: () => getRecentActionRuns(request),
    staleTime: 0,
    gcTime: 0,
    retry: false,
  })
  return (
    <>
      {history.isPending && (
        <DropdownLoadingRow>
          <Trans>Loading history</Trans>
        </DropdownLoadingRow>
      )}
      {history.isError && (
        <>
          <div role="alert" className="px-1.5 py-1 text-sm">
            <Trans>Could not load history.</Trans>
          </div>
          <DropdownMenuItem
            onSelect={(event) => {
              event.preventDefault()
              void history.refetch()
            }}
          >
            <Trans>Retry</Trans>
          </DropdownMenuItem>
        </>
      )}
      {history.isSuccess && !history.data.length && (
        <p role="status" className="px-1.5 py-1 text-sm text-muted-foreground">
          <Trans>No action runs yet.</Trans>
        </p>
      )}
      {history.data?.length ? (
        <ul
          aria-label={t({ message: 'Recent action runs' })}
          className="px-1.5"
        >
          {history.data.map((run) => {
            const actor = run.actor
            const age = relativeTime(
              run.createdAt,
              Date.now(),
              i18n.locale,
              'narrow',
            )
            const timestamp = new Intl.DateTimeFormat(i18n.locale, {
              dateStyle: 'medium',
              timeStyle: 'short',
            }).format(new Date(run.createdAt))
            return (
              <li key={run.id} className="flex items-center gap-1.5 py-1">
                <ActionRunStatus
                  status={run.status}
                  conclusion={run.conclusion}
                  appearance="icon"
                />
                <span
                  className="min-w-0 truncate text-sm text-muted-foreground"
                  title={t`${timestamp} by ${actor}`}
                >
                  <Trans>
                    <time
                      dateTime={run.createdAt}
                      className="text-popover-foreground"
                    >
                      {age}
                    </time>{' '}
                    by {actor}
                  </Trans>
                </span>
              </li>
            )
          })}
        </ul>
      ) : null}
      {viewAll && (
        <>
          <DropdownMenuSeparator />
          <DropdownMenuItem asChild>
            <Link
              to="/github/$owner/$repo/$branch/actions"
              params={request}
              search={{ action: request.actionName }}
            >
              <Trans>View run history</Trans>
            </Link>
          </DropdownMenuItem>
        </>
      )}
    </>
  )
}

function HistorySubmenu({
  runItem,
  title,
  children,
}: {
  runItem: ReactElement
  title: string
  children: ReactNode
}) {
  const trigger = useRef<HTMLDivElement>(null)
  const [offset, setOffset] = useState({ side: 0, align: 0 })
  function position(open: boolean) {
    const button = trigger.current
    const parent = button?.closest('[role=menu]')
    if (!open || !button || !(parent instanceof HTMLElement)) return
    const row = button.getBoundingClientRect()
    const menu = parent.getBoundingClientRect()
    // Radix anchors a submenu to its trigger. Our trigger occupies only the trailing
    // column, so clear the parent menu on a left flip, or the active row on narrow screens.
    const width =
      18 * parseFloat(getComputedStyle(document.documentElement).fontSize)
    const fitsRight =
      document.documentElement.clientWidth - menu.right >= width + 8
    const fitsLeft = menu.left >= width + 8
    // The parent scales during its opening animation. Use layout pixels for offsets.
    const scale = menu.width / parent.offsetWidth || 1
    setOffset({
      side: !fitsRight && fitsLeft ? (row.left - menu.left) / scale + 2 : 0,
      align: !fitsRight && !fitsLeft ? button.offsetHeight + 2 : 0,
    })
  }
  return (
    <DropdownMenuSub onOpenChange={position}>
      <div
        className="group/action grid grid-cols-[minmax(0,1fr)_auto] rounded-md hover:bg-accent hover:text-accent-foreground focus-within:bg-accent focus-within:text-accent-foreground has-[[aria-expanded=true]]:bg-accent has-[[aria-expanded=true]]:text-accent-foreground"
        onKeyDown={(event) => {
          const button = trigger.current
          if (
            button &&
            event.target !== button &&
            event.key ===
              (button.closest('[dir]')?.getAttribute('dir') === 'rtl'
                ? 'ArrowLeft'
                : 'ArrowRight')
          ) {
            event.preventDefault()
            button.click()
          }
        }}
      >
        {runItem}
        <DropdownMenuSubTrigger
          ref={trigger}
          aria-label={title}
          title={title}
          className="w-8 justify-center text-muted-foreground pointer-coarse:w-11 [&>svg]:mx-auto pointer-fine:[&>svg]:opacity-0 group-hover/action:[&>svg]:opacity-100 group-focus-within/action:[&>svg]:opacity-100 aria-expanded:[&>svg]:opacity-100"
        />
      </div>
      <DropdownMenuPortal>
        <DropdownMenuSubContent
          aria-label={title}
          onFocusOutside={(event) => {
            const row = trigger.current?.parentElement
            // Radix briefly focuses the parent menu as the pointer crosses
            // from the chevron to the label on the way to a left-hand flyout.
            if (
              event.target instanceof Node &&
              (row?.contains(event.target) ||
                event.target === row?.closest('[role=menu]'))
            )
              event.preventDefault()
          }}
          collisionPadding={8}
          sideOffset={offset.side}
          alignOffset={offset.align}
          className="w-72 max-w-[calc(100vw-1rem)]"
        >
          {children}
        </DropdownMenuSubContent>
      </DropdownMenuPortal>
    </DropdownMenuSub>
  )
}

export function ActionHistoryMenu({
  request,
  label,
  viewAll,
  layout,
  runItem,
}: Props) {
  const { t } = useLingui()
  const title = t`Recent runs for ${label}`
  const content = <RecentRuns request={request} viewAll={viewAll} />
  const icon = <HugeiconsIcon icon={MoreVertical} aria-hidden="true" />
  if (runItem)
    return (
      <HistorySubmenu title={title} runItem={runItem}>
        {content}
      </HistorySubmenu>
    )
  return (
    <DropdownMenu modal={false}>
      <DropdownMenuTrigger asChild>
        {layout === 'sidebar' ? (
          <SidebarMenuAction
            showOnHover
            aria-label={title}
            className="top-0! right-0 h-full w-8 rounded-l-none rounded-r-md text-muted-foreground after:inset-0 after:block! peer-hover/menu-button:text-muted-foreground hover:bg-transparent hover:text-sidebar-accent-foreground focus-visible:text-sidebar-accent-foreground aria-expanded:text-sidebar-accent-foreground pointer-coarse:w-11"
          >
            {icon}
          </SidebarMenuAction>
        ) : (
          <Button
            variant="outline"
            size={layout === 'inline' ? 'icon-sm' : 'icon'}
            aria-label={title}
          >
            {icon}
          </Button>
        )}
      </DropdownMenuTrigger>
      <DropdownMenuContent
        side={layout === 'sidebar' ? 'right' : 'bottom'}
        align={layout === 'sidebar' ? 'start' : 'end'}
        sideOffset={layout === 'sidebar' ? 8 : 4}
        collisionPadding={8}
        aria-label={title}
        className="w-72 max-w-[calc(100vw-1rem)]"
      >
        {content}
      </DropdownMenuContent>
    </DropdownMenu>
  )
}
