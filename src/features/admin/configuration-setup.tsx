import {
  Trans as UiTrans,
  useLingui as useUiMessages,
} from '@lingui/react/macro'
import { HugeiconsIcon } from '@hugeicons/react'
import Book02Icon from '@hugeicons/core-free-icons/Book02Icon'
import FileImportIcon from '@hugeicons/core-free-icons/FileImportIcon'
import ArrowUpRight01Icon from '@hugeicons/core-free-icons/ArrowUpRight01Icon'
import { Button } from '#/components/ui/button'
import type { ConfigurationSetupOptions } from '#/plugins/client'

function ConfigurationArtwork() {
  return (
    <div
      aria-hidden="true"
      className="pointer-events-none absolute top-1/2 right-10 -z-10 hidden h-32 w-28 -translate-y-1/2 @min-[38rem]:block"
    >
      <div className="absolute inset-1 -translate-x-5 -rotate-12 rounded-xl border bg-muted/60 opacity-60" />
      <div className="absolute inset-1 translate-x-5 rotate-12 rounded-xl border bg-card shadow-sm" />
      <div className="absolute inset-0 -rotate-3 space-y-2 rounded-xl border bg-background p-4 shadow-md">
        <div className="mb-4 font-mono text-xs font-medium">.pages.yml</div>
        <div className="h-1.5 w-10 rounded-full bg-emerald-500/70" />
        <div className="ml-3 h-1.5 w-14 rounded-full bg-foreground/20" />
        <div className="h-1.5 w-12 rounded-full bg-emerald-500/70" />
        <div className="ml-3 h-1.5 w-16 rounded-full bg-foreground/20" />
        <div className="ml-3 h-1.5 w-10 rounded-full bg-foreground/20" />
      </div>
    </div>
  )
}

export function ConfigurationImportButton({
  onImport,
  disabled,
  primary,
  compact,
}: {
  onImport: () => void
  disabled: boolean
  primary?: boolean
  compact?: boolean
}) {
  const { t: _t } = useUiMessages()
  return (
    <Button
      type="button"
      title={compact ? _t({ message: 'Import' }) : undefined}
      variant={primary ? 'default' : 'outline'}
      disabled={disabled}
      onClick={onImport}
      className={
        compact ? '@max-2xl/header:w-8 @max-2xl/header:px-0!' : undefined
      }
    >
      <HugeiconsIcon
        icon={FileImportIcon}
        data-icon="inline-start"
        aria-hidden="true"
      />
      <span className={compact ? '@max-2xl/header:sr-only' : undefined}>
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
      <div className="@min-[38rem]:mr-44">
        <h2 className="text-base font-medium tracking-tight">
          <UiTrans>Configure your project</UiTrans>
        </h2>
        <p className="mt-1 mb-4 text-sm text-muted-foreground">
          {description ?? (
            <UiTrans>
              Import a configuration from Decap CMS or Sveltia CMS, or write
              your own <code>.pages.yml</code> below.
            </UiTrans>
          )}
        </p>
        <div className="flex flex-wrap gap-2">
          {action}
          <ConfigurationImportButton
            onImport={onImport}
            disabled={disabled}
            primary={!action}
          />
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
