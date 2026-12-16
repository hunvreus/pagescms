import {
  Trans as UiTrans,
  useLingui as useUiMessages,
} from '@lingui/react/macro'
import { HugeiconsIcon } from '@hugeicons/react'
import Book02Icon from '@hugeicons/core-free-icons/Book02Icon'
import ImportIcon from '@hugeicons/core-free-icons/ImportIcon'
import ArrowUpRight01Icon from '@hugeicons/core-free-icons/ArrowUpRight01Icon'
import { Button } from '#/components/ui/button'
import type { ConfigurationSetupOptions } from '#/plugins/client'

function ConfigurationArtwork() {
  return (
    <div
      aria-hidden="true"
      className="pointer-events-none absolute top-1/2 right-9 -z-10 hidden w-40 origin-right -translate-y-1/2 scale-75 font-mono select-none @min-[30rem]:block @min-[38rem]:scale-100"
    >
      <div className="absolute inset-1 translate-x-3 rotate-6 rounded-xl border bg-muted/60 shadow-xs" />
      <div className="relative -rotate-3 overflow-hidden rounded-xl border bg-background shadow-sm">
        <div className="flex items-center gap-2 border-b bg-card px-3 py-2 text-xs font-medium">
          <img src="/favicon.svg" alt="" className="size-3.5" />
          .pages.yml
        </div>
        <div className="px-3 py-2.5 text-[11px]/4 text-muted-foreground [&_span]:text-purple-700 dark:[&_span]:text-purple-300">
          <div>
            <span>content</span>:
          </div>
          <div className="ml-[2ch]">
            - <span>name</span>: posts
          </div>
          <div className="ml-[4ch]">
            <span>type</span>: collection
          </div>
          <div className="ml-[4ch]">
            <span>path</span>: posts
          </div>
        </div>
      </div>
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
