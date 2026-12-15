import { Trans } from '@lingui/react/macro'
import { HugeiconsIcon } from '@hugeicons/react'
import ArrowRight from '@hugeicons/core-free-icons/ArrowRight02Icon'
import { cn } from 'cn'
import { Button } from '#/components/ui/button'
import { DialogTrigger } from '#/components/ui/dialog'
import { REPOSITORY_TEMPLATES } from '#/shared/repository-templates'
import type { RepositoryTemplate } from '#/shared/repository-templates'

const logoPositions: Record<string, string> = {
  hugo: 'left-3 top-2 -rotate-15',
  sveltekit: 'left-20 -top-1 rotate-12',
  eleventy: 'right-1 top-4 rotate-15',
  gatsby: 'left-8 top-30 rotate-12',
  vitepress: 'left-24 top-28 -rotate-15',
  docusaurus: 'right-0 top-31 rotate-12',
  nextjs: 'left-2 top-16 -rotate-12 z-10 size-14 opacity-100',
  nuxt: 'right-2 top-15 rotate-12 z-10 size-14 opacity-100',
  astro: 'left-16 top-11 z-20 size-16 opacity-100 shadow-md',
}

function TemplateArtwork() {
  return (
    <div
      aria-hidden="true"
      className="pointer-events-none absolute top-1/2 right-3 -z-10 h-40 w-48 origin-right -translate-y-1/2 scale-55 min-[480px]:right-4 min-[480px]:scale-80 sm:right-5 sm:scale-100"
    >
      {REPOSITORY_TEMPLATES.map((template) => {
        const position = logoPositions[template.framework]
        if (!position) return null
        return (
          <span
            key={template.id}
            className={cn(
              'absolute grid size-10 place-items-center rounded-[25%] border bg-background opacity-35 shadow-sm',
              position,
            )}
          >
            <TemplateLogo template={template} className="size-[54%]" />
          </span>
        )
      })}
    </div>
  )
}

export function TemplateCard({ disabled = false }: { disabled?: boolean }) {
  const count = REPOSITORY_TEMPLATES.length
  const button = (
    <Button disabled={disabled} type="button">
      <Trans>Browse templates</Trans>
      <HugeiconsIcon
        icon={ArrowRight}
        data-icon="inline-end"
        aria-hidden="true"
      />
    </Button>
  )

  return (
    <section className="relative isolate overflow-hidden rounded-xl border bg-muted/30 p-5">
      <TemplateArtwork />
      <div className="mr-26 min-[480px]:mr-40 sm:mr-52">
        <h2 className="text-base font-medium tracking-tight">
          <Trans>Start a new site</Trans>
        </h2>
        <p className="mt-1 mb-4 text-sm text-muted-foreground max-sm:text-balance">
          <Trans>
            Choose from {count} blog and docs templates for Astro, Next.js,
            Hugo, VitePress, and more.
          </Trans>
        </p>
      </div>
      {disabled ? button : <DialogTrigger asChild>{button}</DialogTrigger>}
    </section>
  )
}

export function TemplateLogo({
  template,
  className,
}: {
  template: RepositoryTemplate
  className?: string
}) {
  const { framework, logo } = template
  return (
    <>
      <img
        alt=""
        className={cn(
          'size-7 shrink-0 object-contain',
          {
            'dark:hidden': framework === 'astro',
            'dark:invert': framework === 'nextjs' || framework === 'eleventy',
            'dark:brightness-150': framework === 'gatsby',
          },
          className,
        )}
        src={logo}
        width={28}
        height={28}
      />
      {framework === 'astro' ? (
        <img
          alt=""
          src="/images/templates/astro-dark.svg"
          className={cn(
            'hidden size-7 shrink-0 object-contain dark:block',
            className,
          )}
          width={28}
          height={28}
        />
      ) : null}
    </>
  )
}
