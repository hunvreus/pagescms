// @vitest-environment jsdom
import { act } from 'react'
import { createRoot } from 'react-dom/client'
import { expect, it, vi } from 'vitest'
import { DashboardTop } from './ui-slot'

vi.mock('#pagescms/deployment/client', () => ({
  default: {
    slots: [
      {
        dashboardTop: async () => {
          throw new Error('chunk unavailable')
        },
      },
      {
        dashboardTop: async () => ({
          default: () => {
            throw new Promise(() => {})
          },
        }),
      },
      { dashboardTop: async () => ({ default: () => <span>Available</span> }) },
    ],
  },
}))

it('isolates failed and suspended contributions from their siblings', async () => {
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true)
  vi.spyOn(console, 'error').mockImplementation(() => {})
  const log = vi.spyOn(console, 'warn').mockImplementation(() => {})
  const element = document.createElement('div')
  const root = createRoot(element)
  try {
    await act(async () => root.render(<DashboardTop accountId="test" />))
    expect(element.textContent).toBe('Available')
    expect(log).toHaveBeenCalled()
  } finally {
    await act(async () => root.unmount())
    vi.restoreAllMocks()
    vi.unstubAllGlobals()
  }
})
