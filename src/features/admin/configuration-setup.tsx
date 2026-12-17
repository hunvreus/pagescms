import {
  Trans as UiTrans,
  useLingui as useUiMessages,
} from '@lingui/react/macro'
import { HugeiconsIcon } from '@hugeicons/react'
import Book02Icon from '@hugeicons/core-free-icons/Book02Icon'
import ImportIcon from '@hugeicons/core-free-icons/ImportIcon'
import ArrowUpRight01Icon from '@hugeicons/core-free-icons/ArrowUpRight01Icon'
import { SetupBanner } from '#/components/setup-banner'
import { Button } from '#/components/ui/button'
import type { ConfigurationSetupOptions } from '#/plugins/client'

function ConfigurationArtwork() {
  return (
    <div className="relative w-40 font-mono">
      <div className="absolute inset-1 translate-x-3 rotate-6 rounded-xl border bg-muted/60 shadow-xs" />
      <div className="relative -rotate-3 overflow-hidden rounded-xl border bg-background shadow-sm">
        <div className="border-b bg-card px-3 py-2 text-xs font-medium">
          .pages.yml
        </div>
        <div className="grid gap-2.5 px-3 py-3.5">
          <div className="h-1.5 w-12 rounded-full bg-purple-500/45 dark:bg-purple-300/60" />
          {['w-10', 'w-16', 'w-12'].map((width) => (
            <div key={width} className="ml-3 flex gap-1.5">
              <span className="h-1.5 w-7 rounded-full bg-purple-500/45 dark:bg-purple-300/60" />
              <span
                className={`h-1.5 rounded-full bg-foreground/20 ${width}`}
              />
            </div>
          ))}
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
      size={inHeader ? 'default' : 'sm'}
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
    <SetupBanner
      aria-label={_t({ message: 'Configuration setup' })}
      artwork={<ConfigurationArtwork />}
      title={<UiTrans>Configure your project</UiTrans>}
      description={
        description ?? (
          <UiTrans>
            Import a configuration from Decap CMS or Sveltia CMS, or write your
            own <code>.pages.yml</code> below.
          </UiTrans>
        )
      }
      note={note}
    >
      {action}
      <ConfigurationImportButton onImport={onImport} disabled={disabled} />
      <Button
        asChild
        variant="outline"
        size="sm"
        className={action ? '@max-sm:w-7 @max-sm:px-0!' : undefined}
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
    </SetupBanner>
  )
}
