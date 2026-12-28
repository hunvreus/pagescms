import type { ReactNode } from 'react'
import { EmptyMedia } from '#/components/ui/empty'

function Illustration({ children }: { children: ReactNode }) {
  return (
    <EmptyMedia aria-hidden="true" className="mb-1">
      <svg width="52" height="40" viewBox="0 0 52 40">
        {children}
      </svg>
    </EmptyMedia>
  )
}

const folder =
  'M0 4Q0 0 4 0H12Q14 0 15.5 1.5L18 4H34Q38 4 38 8V24Q38 28 34 28H4Q0 28 0 24Z'

export function RepositoryIllustration() {
  return (
    <Illustration>
      <path
        d={folder}
        transform="translate(10 4) rotate(10 19 14)"
        className="fill-muted stroke-foreground/20"
      />
      <path
        d={folder}
        transform="translate(4 9) rotate(-7 19 14)"
        fill="color-mix(in srgb, var(--ring) 24%, var(--background))"
        stroke="color-mix(in srgb, var(--ring) 70%, var(--background))"
      />
    </Illustration>
  )
}

function StackedCards({ children }: { children: ReactNode }) {
  return (
    <Illustration>
      <rect
        x="10"
        y="3"
        width="38"
        height="31"
        rx="4.5"
        transform="rotate(9 29 19)"
        className="fill-muted stroke-foreground/20"
      />
      <g transform="rotate(-6 23 22)">
        <rect
          x="4"
          y="6"
          width="39"
          height="30"
          rx="4.5"
          className="fill-background stroke-foreground/20"
        />
        {children}
      </g>
    </Illustration>
  )
}

export function ConfigurationIllustration() {
  return (
    <StackedCards>
      <path d="M4 13h39" className="stroke-foreground/20" />
      <g strokeWidth="2" strokeLinecap="round">
        <path
          d="M9 9.5h10 M22 22.5h9 M22 27h15 M22 31.5h11"
          className="stroke-foreground/25"
        />
        <path
          d="M9 18h11 M13 22.5h5 M13 27h5 M13 31.5h5"
          className="stroke-purple-500/60 dark:stroke-purple-300/70"
        />
      </g>
    </StackedCards>
  )
}

export function MediaIllustration() {
  return (
    <StackedCards>
      <rect
        x="7"
        y="9"
        width="33"
        height="24"
        rx="2.5"
        className="fill-muted"
      />
      <g className="fill-blue-400/80 dark:fill-blue-300/80">
        <circle cx="15" cy="16" r="2.7" />
        <path
          d="M13 33L28 17Q29.5 15 31 17L40 26V30.5Q40 33 37.5 33Z"
          opacity=".48"
        />
        <path d="M7 30.5L16 22Q18 20 20 22L31 33H9.5Q7 33 7 30.5Z" />
      </g>
    </StackedCards>
  )
}

export function PreviewIllustration() {
  return (
    <StackedCards>
      <path d="M4 13h39" className="stroke-foreground/20" />
      <path
        d="M9 9.5h2 M15 9.5h2"
        strokeWidth="2"
        strokeLinecap="round"
        className="stroke-foreground/30"
      />
      <g className="text-emerald-600 dark:text-emerald-400">
        <path
          d="M13 24.5Q23.5 10 34 24.5Q23.5 39 13 24.5Z"
          stroke="currentColor"
          strokeWidth="1.5"
          fill="currentColor"
          fillOpacity=".15"
        />
        <circle cx="23.5" cy="24.5" r="3.5" fill="currentColor" />
      </g>
    </StackedCards>
  )
}
