import { useLayoutEffect, useRef, useState } from 'react'
import { Trans } from '@lingui/react/macro'
import { HugeiconsIcon } from '@hugeicons/react'
import ChevronLeft from '@hugeicons/core-free-icons/ChevronLeftIcon'
import ChevronRight from '@hugeicons/core-free-icons/ChevronRightIcon'

import { Button } from '#/components/ui/button'
import { ButtonGroup } from '#/components/ui/button-group'
import { REPOSITORY_TEMPLATES } from '#/shared/repository-templates'
import type { RepositoryTemplate } from '#/shared/repository-templates'
import { TemplateLogo } from './repository-template-preview'

export function TemplateCarousel({
  selected,
  onSelect,
  disabled,
}: {
  selected: RepositoryTemplate
  onSelect: (id: string) => void
  disabled: boolean
}) {
  const track = useRef<HTMLDivElement>(null)
  const active = useRef<HTMLLabelElement>(null)
  const [atStart, setAtStart] = useState(true)
  const [atEnd, setAtEnd] = useState(false)

  function updateEdges() {
    const row = track.current
    if (!row) return
    setAtStart(row.scrollLeft < 1)
    setAtEnd(row.scrollLeft + row.clientWidth >= row.scrollWidth - 1)
  }

  useLayoutEffect(() => {
    const row = track.current
    if (!row) return
    const reveal = () => {
      const tile = active.current
      if (!tile) return
      // Keep the selected card visible on deep links and keyboard navigation.
      const left = tile.offsetLeft - 4
      const right = tile.offsetLeft + tile.offsetWidth + 4
      if (left < row.scrollLeft) row.scrollTo({ left, behavior: 'instant' })
      else if (right > row.scrollLeft + row.clientWidth)
        row.scrollTo({ left: right - row.clientWidth, behavior: 'instant' })
      updateEdges()
    }
    reveal()
    const observer = new ResizeObserver(reveal)
    observer.observe(row)
    return () => observer.disconnect()
  }, [selected])

  function scrollPage(direction: number) {
    const row = track.current
    if (row) row.scrollBy({ left: direction * row.clientWidth })
  }

  return (
    <div className="min-w-0 space-y-2">
      <div className="flex items-center justify-between">
        <span id="template-label" className="text-sm font-medium">
          <Trans>Template</Trans>
        </span>
        <ButtonGroup>
          <Button
            type="button"
            variant="outline"
            size="icon-sm"
            disabled={disabled || atStart}
            onClick={() => scrollPage(-1)}
          >
            <HugeiconsIcon aria-hidden="true" icon={ChevronLeft} />
            <span className="sr-only">
              <Trans>Previous templates</Trans>
            </span>
          </Button>
          <Button
            type="button"
            variant="outline"
            size="icon-sm"
            disabled={disabled || atEnd}
            onClick={() => scrollPage(1)}
          >
            <HugeiconsIcon aria-hidden="true" icon={ChevronRight} />
            <span className="sr-only">
              <Trans>Next templates</Trans>
            </span>
          </Button>
        </ButtonGroup>
      </div>
      <div
        ref={track}
        role="radiogroup"
        aria-labelledby="template-label"
        onScroll={updateEdges}
        className="no-scrollbar relative -mx-1 grid snap-x snap-mandatory scroll-px-1 auto-cols-[calc((100%-0.75rem)/2)] grid-flow-col gap-3 overflow-x-auto overscroll-x-contain p-1 motion-safe:scroll-smooth min-[360px]:auto-cols-[calc((100%-1.5rem)/3)] sm:auto-cols-[calc((100%-2.25rem)/4)]"
      >
        {REPOSITORY_TEMPLATES.map((template) => (
          <label
            key={template.id}
            ref={template.id === selected.id ? active : undefined}
            className="relative min-w-0 snap-start"
          >
            <input
              type="radio"
              className="peer sr-only"
              name="template"
              value={template.id}
              checked={selected.id === template.id}
              disabled={disabled}
              onChange={() => onSelect(template.id)}
            />
            <span className="flex h-full min-h-24 cursor-pointer flex-col items-center justify-center rounded-lg border px-1 py-3 text-center text-xs peer-not-checked:hover:border-foreground/40 peer-checked:border-ring peer-checked:inset-ring peer-checked:inset-ring-ring peer-focus-visible:inset-ring-2 peer-focus-visible:inset-ring-ring peer-disabled:cursor-default sm:text-sm">
              <TemplateLogo template={template} className="mb-2" />
              <span className="font-medium [overflow-wrap:anywhere]">
                {template.name}
              </span>
              <span className="text-xs text-muted-foreground [overflow-wrap:anywhere]">
                {template.kind === 'blog' ? (
                  <Trans>Blog</Trans>
                ) : (
                  <Trans>Docs</Trans>
                )}
              </span>
            </span>
          </label>
        ))}
      </div>
    </div>
  )
}
