import type { Ref } from 'react'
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
    <div className="relative w-36 -translate-x-1 font-mono">
      <div className="absolute inset-1 translate-x-2.5 rotate-6 rounded-xl border bg-muted/60 shadow-xs" />
      <div className="relative -rotate-3 overflow-hidden rounded-xl border bg-background shadow-sm">
        <div className="border-b bg-card px-3 py-2 text-xs font-medium">
          .pages.yml
        </div>
        <div className="grid gap-2.5 px-3 py-2.5">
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

export function ConfigurationSetup({
  triggerRef,
  onImport,
  disabled,
  action,
  description,
  note,
}: Partial<ConfigurationSetupOptions> & {
  triggerRef?: Ref<HTMLButtonElement>
  onImport: () => void
  disabled: boolean
}) {
  const { t: _t } = useUiMessages()
  return (
    <SetupBanner
      aria-label={_t({ message: 'Configuration setup' })}
      artwork={<ConfigurationArtwork />}
      showArtworkOnMobile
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
      <Button
        ref={triggerRef}
        type="button"
        size="sm"
        disabled={disabled}
        onClick={onImport}
      >
        <HugeiconsIcon
          icon={ImportIcon}
          data-icon="inline-start"
          aria-hidden="true"
        />
        <UiTrans>Import…</UiTrans>
      </Button>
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
