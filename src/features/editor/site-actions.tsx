import { createContext, useContext, useSyncExternalStore } from 'react'
import { useLingui as useUiMessages } from '@lingui/react/macro'
import { HugeiconsIcon } from '@hugeicons/react'
import ArrowUpRight01Icon from '@hugeicons/core-free-icons/ArrowUpRight01Icon'
import ChevronDownIcon from '@hugeicons/core-free-icons/ChevronDownIcon'
import Link02Icon from '@hugeicons/core-free-icons/Link02Icon'
import Pen01Icon from '@hugeicons/core-free-icons/Pen01Icon'
import ViewIcon from '@hugeicons/core-free-icons/ViewIcon'
import {
  DropdownMenu,
  DropdownMenuTrigger,
  DropdownMenuItem,
  DropdownMenuContent,
} from '#/components/ui/dropdown-menu'
import {
  Tooltip,
  TooltipContent,
  TooltipProvider,
  TooltipTrigger,
} from '#/components/ui/tooltip'
import { Spinner } from '#/components/ui/spinner'
import { ButtonGroup } from '#/components/ui/button-group'
import { Button } from '#/components/ui/button'
import { useRepositoryGitHubLink } from '#/hooks/use-repository-github-link'
import { EntryActions } from '#/features/plugins/ui-slot'
import { findContentSchema } from '#/shared/configuration-content'
import { isRecord } from '#/shared/json'
import {
  siteTarget,
  sitePath,
  SiteBinding,
  SitePage,
  SiteSettings,
} from '#/shared/site'
import type { ClientSlotProps, RepositoryPageProps } from '#/plugins/client'

export const SiteContext = createContext<
  (RepositoryPageProps & { config: Record<string, unknown> }) | null
>(null)

export function fieldBindings(
  fields: unknown,
  values: unknown,
): ClientSlotProps['entryActions']['bindings'] {
  if (!Array.isArray(fields) || !isRecord(values)) return []
  return fields.flatMap((field) => {
    if (!isRecord(field) || typeof field.name !== 'string' || !field.preview)
      return []
    if (field.list || field.type === 'object' || field.type === 'block')
      return []
    const rules = SiteBinding.safeParse(field.preview).data
    if (!rules) return []
    const value = values[field.name]
    if (value != null && typeof value === 'object') return []
    const fallback =
      field.type === 'image'
        ? 'src'
        : field.type === 'rich-text'
          ? 'html'
          : 'text'
    return (Array.isArray(rules) ? rules : [rules]).map((rule) => {
      const bind = typeof rule === 'string' ? fallback : (rule.bind ?? fallback)
      return {
        target: typeof rule === 'string' ? rule : rule.target,
        bind,
        value: String(value ?? ''),
        markdown:
          bind === 'html' &&
          field.type === 'rich-text' &&
          (!isRecord(field.options) || field.options.format !== 'html'),
      }
    })
  })
}

// Match EditorBody's lg breakpoint when switching between one and two panes.
const splitView = '(min-width: 64rem)'
function subscribeLayout(onChange: () => void) {
  const query = window.matchMedia(splitView)
  query.addEventListener('change', onChange)
  return () => query.removeEventListener('change', onChange)
}

function PreviewButton({
  label,
  open,
  toggle,
}: {
  label: string
  open: boolean
  toggle: () => void
}) {
  const { t } = useUiMessages()
  const split = useSyncExternalStore(
    subscribeLayout,
    () => window.matchMedia(splitView).matches,
    () => true,
  )
  const back = open && !split
  const action = back ? t({ message: 'Editor' }) : label
  return (
    <Button
      type="button"
      variant="outline"
      className="max-md:size-8 max-md:px-0 aria-pressed:bg-muted aria-pressed:text-foreground dark:aria-pressed:bg-input/50"
      aria-pressed={split ? open : undefined}
      aria-label={action}
      title={action}
      onClick={toggle}
    >
      <HugeiconsIcon icon={back ? Pen01Icon : ViewIcon} aria-hidden="true" />
      <span className="hidden md:inline">{action}</span>
    </Button>
  )
}

export function SiteActions({
  name,
  file = '',
  revision,
  saved,
  draft,
  raw,
  locale,
  panel,
}: {
  name: string
  file?: string
  revision?: string | null
  saved?: unknown
  draft?: unknown
  raw: boolean
  locale?: string
  panel: HTMLElement | null
}) {
  const context = useContext(SiteContext)
  const canViewGitHub = useRepositoryGitHubLink()
  const { t } = useUiMessages()
  if (!context) return null
  const { config, ...coordinates } = context
  const schema = findContentSchema(config, name)
  if (!schema) return null
  const page = SitePage.safeParse(schema.site).data
  const settings = SiteSettings.safeParse(
    isRecord(config.settings) ? config.settings.site : null,
  ).data
  const target = siteTarget(settings, coordinates.branch)
  const base = target?.url
  const path =
    page && revision ? sitePath(page.path, file, saved, locale) : undefined
  const template =
    page?.template ??
    (page && !revision && schema.type === 'file'
      ? sitePath(page.path, file, undefined, locale)
      : undefined)
  const label = t({ message: 'Open page' })
  const website = t({ message: 'Website' })
  const renderPageActions: ClientSlotProps['entryActions']['renderPageActions'] =
    ({ preview, fragment, status } = {}) => {
      const href = base && path ? base + path : undefined
      if (!href && !preview) return null
      const destination = href && href + (fragment ? '#' + fragment : '')
      const logs = canViewGitHub ? status?.logs : undefined
      const title = status ? website + ' · ' + status.label : website
      const color =
        status &&
        {
          unknown: 'bg-muted-foreground',
          success: 'bg-green-500',
          pending: 'bg-amber-500',
          failure: 'bg-red-500',
        }[status.state]
      const deployment = status && (
        <span
          className={
            'flex items-center gap-1.5 ' +
            {
              pending: 'text-amber-700 dark:text-amber-400',
              failure: 'text-destructive',
              unknown: 'text-muted-foreground',
              success: 'text-emerald-700 dark:text-emerald-400',
            }[status.state]
          }
        >
          {status.label}
          {status.state === 'pending' && <Spinner aria-hidden="true" />}
        </span>
      )
      const arrow = (
        <HugeiconsIcon
          className="ml-auto shrink-0 opacity-50"
          icon={ArrowUpRight01Icon}
          aria-hidden="true"
        />
      )
      return (
        <ButtonGroup>
          {preview && <PreviewButton {...preview} />}
          {destination && (
            <TooltipProvider>
              <Tooltip>
                <TooltipTrigger asChild>
                  <Button variant="outline" size="icon" className="w-9" asChild>
                    <a
                      href={destination}
                      aria-label={label}
                      target="_blank"
                      rel="noopener noreferrer"
                    >
                      <HugeiconsIcon icon={Link02Icon} aria-hidden="true" />
                    </a>
                  </Button>
                </TooltipTrigger>
                <TooltipContent side="bottom">{label}</TooltipContent>
              </Tooltip>
            </TooltipProvider>
          )}
          {destination && status && (
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <Button
                  type="button"
                  variant="outline"
                  className="gap-1 px-2"
                  title={title}
                  aria-label={title}
                >
                  <span
                    aria-hidden="true"
                    className={'size-1.5 rounded-full ' + color}
                  />
                  <HugeiconsIcon
                    icon={ChevronDownIcon}
                    className="size-3.5 opacity-50"
                    aria-hidden="true"
                  />
                </Button>
              </DropdownMenuTrigger>
              <DropdownMenuContent
                align="end"
                collisionPadding={12}
                aria-label={website}
                className="w-max min-w-40 max-w-[calc(100vw-2rem)]"
              >
                {logs ? (
                  <DropdownMenuItem asChild>
                    <a
                      href={logs.href}
                      title={logs.label}
                      target="_blank"
                      rel="noopener noreferrer"
                    >
                      {deployment}
                      <span className="sr-only">{logs.label}</span>
                      {arrow}
                    </a>
                  </DropdownMenuItem>
                ) : (
                  <DropdownMenuItem
                    disabled
                    className="data-disabled:opacity-100"
                  >
                    {deployment}
                  </DropdownMenuItem>
                )}
                {status.refresh && (
                  <DropdownMenuItem onSelect={status.refresh.run}>
                    {status.refresh.label}
                  </DropdownMenuItem>
                )}
              </DropdownMenuContent>
            </DropdownMenu>
          )}
        </ButtonGroup>
      )
    }
  return (
    <EntryActions
      renderPageActions={renderPageActions}
      key={JSON.stringify([
        name,
        file,
        base,
        coordinates.repoId,
        coordinates.owner,
        coordinates.repo,
        coordinates.accountId,
        coordinates.branch,
      ])}
      {...coordinates}
      raw={raw}
      collection={schema.type === 'collection'}
      locale={locale}
      panel={panel}
      name={name}
      file={file}
      revision={revision ?? undefined}
      path={path}
      template={template}
      base={base}
      environment={target?.environment}
      menu={!!page && page.menu !== false}
      menuExplicit={page?.menu === true}
      bindings={page && !raw ? fieldBindings(schema.fields, draft) : []}
    />
  )
}
