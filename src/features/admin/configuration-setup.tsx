import {
  Trans as UiTrans,
  useLingui as useUiMessages,
} from '@lingui/react/macro'
import { HugeiconsIcon } from '@hugeicons/react'
import Book02Icon from '@hugeicons/core-free-icons/Book02Icon'
import ImportIcon from '@hugeicons/core-free-icons/ImportIcon'
import ArrowUpRight01Icon from '@hugeicons/core-free-icons/ArrowUpRight01Icon'
import FileTextIcon from '@hugeicons/core-free-icons/FileTextIcon'
import Folder02Icon from '@hugeicons/core-free-icons/Folder02Icon'
import Image01Icon from '@hugeicons/core-free-icons/Image01Icon'
import Settings02Icon from '@hugeicons/core-free-icons/Settings02Icon'
import SourceCodeIcon from '@hugeicons/core-free-icons/SourceCodeIcon'
import Tag01Icon from '@hugeicons/core-free-icons/Tag01Icon'
import { cn } from 'cn'
import { Button } from '#/components/ui/button'
import type { ConfigurationSetupOptions } from '#/plugins/client'

const configurationIcons = [
  [Folder02Icon, 'top-2 left-10 -rotate-12 opacity-40'],
  [Settings02Icon, 'top-2 right-10 rotate-12 opacity-40'],
  [Tag01Icon, 'bottom-2 left-11 rotate-12 opacity-40'],
  [SourceCodeIcon, 'bottom-2 right-11 -rotate-12 opacity-40'],
  [FileTextIcon, 'top-14 left-2 size-14 -rotate-12'],
  [Image01Icon, 'top-14 right-2 size-14 rotate-12'],
] as const

function ConfigurationArtwork() {
  return (
    <div
      aria-hidden="true"
      className="pointer-events-none absolute top-1/2 right-5 -z-10 hidden h-40 w-52 origin-right -translate-y-1/2 scale-75 @min-[30rem]:block @min-[38rem]:scale-90"
    >
      {configurationIcons.map(([icon, position]) => (
        <span
          key={position}
          className={cn(
            'absolute grid size-10 place-items-center rounded-[25%] border bg-background shadow-sm',
            position,
          )}
        >
          <HugeiconsIcon icon={icon} className="size-1/2" />
        </span>
      ))}
      <span className="absolute top-12 left-18 grid size-16 place-items-center rounded-2xl border bg-background shadow-md">
        <img src="/favicon.svg" alt="" className="size-9" />
      </span>
    </div>
  )
}

export function ConfigurationImportButton({
  onImport,
  disabled,
  inHeader,
}: {
  onImport: () => void
  disabled: boolean
  inHeader?: boolean
}) {
  const { t: _t } = useUiMessages()
  return (
    <Button
      type="button"
      title={inHeader ? _t({ message: 'Import' }) : undefined}
      variant={inHeader ? 'outline' : 'default'}
      disabled={disabled}
      onClick={onImport}
      className={
        inHeader ? '@max-2xl/header:w-8 @max-2xl/header:px-0!' : undefined
      }
    >
      <HugeiconsIcon
        icon={ImportIcon}
        data-icon="inline-start"
        aria-hidden="true"
      />
      <span className={inHeader ? '@max-2xl/header:sr-only' : undefined}>
        <UiTrans>Import</UiTrans>
      </span>
    </Button>
  )
}

export function ConfigurationSetup({
  onImport,
  disabled,
  action,
  description,
  note,
}: Partial<ConfigurationSetupOptions> & {
  onImport: () => void
  disabled: boolean
}) {
  const { t: _t } = useUiMessages()
  return (
    <section
      aria-label={_t({ message: 'Configuration setup' })}
      className="@container relative isolate overflow-hidden rounded-xl border bg-muted/30 p-5"
    >
      <ConfigurationArtwork />
      <div className="@min-[30rem]:mr-40 @min-[38rem]:mr-52">
        <h2 className="text-base font-medium tracking-tight">
          <UiTrans>Configure your project</UiTrans>
        </h2>
        <p className="mt-1 mb-4 text-sm text-pretty text-muted-foreground">
          {description ?? (
            <UiTrans>
              Import a configuration from Decap CMS or Sveltia CMS, or write
              your own <code>.pages.yml</code> below.
            </UiTrans>
          )}
        </p>
        <div className="flex flex-wrap gap-2">
          {action}
          <ConfigurationImportButton onImport={onImport} disabled={disabled} />
          <Button
            asChild
            variant="outline"
            className={action ? '@max-sm:w-8 @max-sm:px-0!' : undefined}
          >
            <a
              href="https://pagescms.org/docs/configuration/"
              target="_blank"
              rel="noreferrer"
            >
              <HugeiconsIcon
                icon={Book02Icon}
                aria-hidden="true"
                data-icon="inline-start"
              />
              <span className={action ? '@max-sm:sr-only' : undefined}>
                <UiTrans>Read the docs</UiTrans>
              </span>
              <HugeiconsIcon
                icon={ArrowUpRight01Icon}
                className={action ? 'opacity-50 @max-sm:hidden' : 'opacity-50'}
                aria-hidden="true"
                data-icon="inline-end"
              />
            </a>
          </Button>
        </div>
        {note && <p className="mt-3 text-xs text-muted-foreground">{note}</p>}
      </div>
    </section>
  )
}
