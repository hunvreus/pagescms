// @vitest-environment jsdom
import { act, useEffect } from 'react'
import { createRoot } from 'react-dom/client'
import { expect, it, vi } from 'vitest'
import { TestI18n } from '#/i18n/test-provider'
import { ProfileSetup } from './profile-setup'
import type { ClientSlotProps } from '#/plugins/client'

const { navigate, update, write } = vi.hoisted(() => ({
  navigate: vi.fn(),
  update: vi.fn(),
  write: vi.fn(() => new Promise<void>(() => {})),
}))
vi.mock(import('@tanstack/react-router'), async (original) => ({
  ...(await original()),
  useRouter: vi
    .fn()
    .mockReturnValue({
      navigate,
      state: { location: { href: '/onboarding' } },
    }),
}))
vi.mock('./use-profile-update', () => ({
  useProfileUpdate: () => ({ mutateAsync: update, isPending: false }),
}))
vi.mock('./profile-picture', () => ({ ProfilePicture: () => null }))
vi.mock('#/features/plugins/ui-slot', () => ({
  ProfileSetupFields: ({
    afterProfileSave,
  }: ClientSlotProps['profileSetupFields']) => {
    useEffect(() => afterProfileSave(write), [afterProfileSave])
    return null
  },
}))

it('continues after the profile saves even when an optional write never settles', async () => {
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true)
  let saved!: () => void
  update.mockReturnValue(
    new Promise<void>((resolve) => {
      saved = resolve
    }),
  )
  const host = document.createElement('div')
  const root = createRoot(host)
  try {
    await act(async () =>
      root.render(
        <TestI18n>
          <ProfileSetup
            destination="/repo"
            user={{
              id: 'user',
              name: 'Editor',
              email: 'editor@example.test',
              image: null,
              githubUsername: null,
            }}
          />
        </TestI18n>,
      ),
    )
    await act(async () => {
      host
        .querySelector('form')!
        .dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }))
    })
    expect(write).not.toHaveBeenCalled()
    expect(navigate).not.toHaveBeenCalled()
    await act(async () => saved())
    expect(write).toHaveBeenCalledOnce()
    expect(navigate).toHaveBeenCalledWith({ href: '/repo', replace: true })
  } finally {
    await act(async () => root.unmount())
    vi.unstubAllGlobals()
  }
})
