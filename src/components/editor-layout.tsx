import { RepositoryContentTop } from '#/components/repository-content-top'
import type { ReactNode } from 'react'

export function EditorLayout({
  header,
  panelRef,
  children,
  contentClassName = 'space-y-5',
}: {
  header: ReactNode
  panelRef?: React.Ref<HTMLDivElement>
  contentClassName?: string
  children: ReactNode
}) {
  return (
    <div className="-m-4 md:-m-6">
      {header}
      <EditorBody panelRef={panelRef} contentClassName={contentClassName}>
        {children}
      </EditorBody>
    </div>
  )
}
// The sticky header can wrap when the breadcrumb or locale controls grow.
function measureHeader(body: HTMLDivElement) {
  const header = body.previousElementSibling
  if (!header || typeof ResizeObserver === 'undefined') return
  const update = () =>
    body.style.setProperty(
      '--editor-header',
      header.getBoundingClientRect().height + 'px',
    )
  update()
  const observer = new ResizeObserver(update)
  observer.observe(header)
  return () => observer.disconnect()
}

export function EditorBody({
  panelRef,
  contentClassName = 'space-y-5',
  children,
}: {
  panelRef?: React.Ref<HTMLDivElement>
  contentClassName?: string
  children: ReactNode
}) {
  return (
    <div
      ref={panelRef ? measureHeader : undefined}
      data-slot="editor-body"
      className="lg:flex lg:overflow-x-clip"
    >
      <div
        data-slot="editor-form"
        className={`mx-auto min-w-0 w-full max-w-3xl p-4 md:p-6 ${contentClassName}`}
      >
        <RepositoryContentTop />
        {children}
      </div>
      {panelRef && (
        <div
          data-slot="editor-preview"
          ref={panelRef}
          className="sticky top-[var(--editor-header,4rem)] h-[calc(100dvh-var(--editor-header,4rem))] min-w-0 self-start overflow-hidden empty:hidden motion-safe:animate-in motion-safe:fade-in motion-safe:duration-200 motion-safe:ease-out motion-safe:max-lg:slide-in-from-top-2 lg:w-1/2 lg:shrink-0 lg:border-l motion-safe:lg:slide-in-from-right-4"
        />
      )}
    </div>
  )
}
