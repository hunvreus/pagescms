// @vitest-environment jsdom
import { act } from 'react'
import { createRoot } from 'react-dom/client'
import { expect, it, vi } from 'vitest'
import { TestI18n } from '#/i18n/test-provider'
import { MediaGridEntry, MediaTableRow } from './media-entry'

it.each(['grid', 'table'])(
  'explains the move limit and keeps delete enabled in the %s menu',
  async (view) => {
    vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true)
    const host = document.body.appendChild(document.createElement('div'))
    const root = createRoot(host)
    const props = {
      coordinates: {
        owner: 'owner',
        repo: 'repo',
        branch: 'main',
        name: 'media',
      },
      entry: {
        id: 'f',
        type: 'file' as const,
        path: 'media/movie.mp4',
        name: 'movie.mp4',
        size: 5000000001,
        sha: 'v',
        contentType: 'video/mp4',
      },
      selected: false,
      canMove: true,
      canRename: true,
      canDelete: true,
      tooLargeToMove: true,
      onDelete: vi.fn(),
      onRename: vi.fn(),
      onMove: vi.fn(),
      onNavigate: vi.fn(),
    }
    try {
      await act(async () =>
        root.render(
          <TestI18n>
            {view === 'grid' ? (
              <MediaGridEntry {...props} />
            ) : (
              <table>
                <tbody>
                  <MediaTableRow {...props} />
                </tbody>
              </table>
            )}
          </TestI18n>,
        ),
      )
      const trigger = host.querySelector<HTMLButtonElement>(
        'button[aria-haspopup="menu"]',
      )!
      await act(async () =>
        trigger.dispatchEvent(
          new KeyboardEvent('keydown', { key: 'ArrowDown', bubbles: true }),
        ),
      )
      const items = Array.from(document.querySelectorAll('[role=menuitem]'))
      expect(
        items
          .filter((i) => i.getAttribute('aria-disabled') === 'true')
          .map((i) => i.textContent),
      ).toEqual(['Rename', 'Move to…'])
      expect(
        items
          .find((i) => i.textContent === 'Delete')
          ?.getAttribute('aria-disabled'),
      ).not.toBe('true')
      expect(document.body.textContent).toContain(
        'This file is too large to rename or move.',
      )
    } finally {
      await act(async () => root.unmount())
      host.remove()
      vi.unstubAllGlobals()
    }
  },
)
