import { Trans } from '@lingui/react/macro'
import { HugeiconsIcon } from '@hugeicons/react'
import ArrowRight from '@hugeicons/core-free-icons/ArrowRight02Icon'
import { cn } from 'cn'
import { SetupBanner } from '#/components/setup-banner'
import { Button } from '#/components/ui/button'
import { DialogTrigger } from '#/components/ui/dialog'
import { REPOSITORY_TEMPLATES } from '#/shared/repository-templates'
import type { RepositoryTemplate } from '#/shared/repository-templates'

const logoPositions: Record<string, string> = {
  hugo: 'left-2 top-1 -rotate-15',
  sveltekit: 'left-16 top-1 rotate-12',
  eleventy: 'right-2 top-1 rotate-15',
  gatsby: 'left-4 bottom-1 rotate-12',
  vitepress: 'left-18 bottom-1 -rotate-15',
  docusaurus: 'right-1 bottom-1 rotate-12',
  nextjs: 'left-1.5 top-9 -rotate-12 z-10 size-12 opacity-100',
  nuxt: 'right-1.5 top-9 rotate-12 z-10 size-12 opacity-100',
  astro: 'left-13 top-8 z-20 size-14 opacity-100 shadow-md',
}

function TemplateArtwork() {
  return (
    <div className="relative size-full">
      {REPOSITORY_TEMPLATES.map((template) => {
        const position = logoPositions[template.framework]
        if (!position) return null
        return (
          <span
            key={template.id}
            className={cn(
              'absolute grid size-8 place-items-center rounded-[25%] border bg-background opacity-35 shadow-sm',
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
    <Button disabled={disabled} type="button" size="sm">
      <Trans>Browse templates</Trans>
      <HugeiconsIcon
        icon={ArrowRight}
        data-icon="inline-end"
        aria-hidden="true"
      />
    </Button>
  )

  return (
    <SetupBanner
      artwork={<TemplateArtwork />}
      showArtworkOnMobile
      title={<Trans>Start a new site</Trans>}
      description={
        <Trans>
          Choose from {count} blog and docs templates for Astro, Next.js, Hugo,
          VitePress, and more.
        </Trans>
      }
    >
      {disabled ? button : <DialogTrigger asChild>{button}</DialogTrigger>}
    </SetupBanner>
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
