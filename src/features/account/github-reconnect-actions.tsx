import { useState } from 'react'
import { useQueryClient } from '@tanstack/react-query'
import { Trans, useLingui } from '@lingui/react/macro'

import { Button } from '#/components/ui/button'
import { Spinner } from '#/components/ui/spinner'

export function GitHubReconnectActions() {
  const { t } = useLingui()
  const queryClient = useQueryClient()
  const [pending, setPending] = useState<'reconnect' | 'sign-out' | null>(null)

  async function recover(action: 'reconnect' | 'sign-out') {
    setPending(action)
    try {
      const { authClient } = await import('#/client/api/auth')
      if (action === 'reconnect') {
        const result = await authClient.linkSocial({
          provider: 'github',
          callbackURL: '/',
          errorCallbackURL: '/',
          disableRedirect: true,
        })
        if (result.error || !result.data.url)
          throw new Error('GitHub reconnection failed')
        window.location.assign(result.data.url)
      } else {
        const result = await authClient.signOut()
        if (result.error) throw result.error
        await queryClient.cancelQueries()
        queryClient.clear()
        window.location.assign('/sign-in')
      }
    } catch {
      const { notifyError } = await import('#/lib/notifications')
      notifyError(
        null,
        action === 'reconnect'
          ? t`GitHub connection is temporarily unavailable.`
          : t`Could not sign out. Try again.`,
      )
      setPending(null)
    }
  }

  return (
    <div className="flex items-center gap-2">
      <Button
        type="button"
        size="sm"
        disabled={pending !== null}
        aria-busy={pending === 'reconnect'}
        onClick={() => void recover('reconnect')}
      >
        <Trans>Reconnect GitHub</Trans>
        {pending === 'reconnect' ? <Spinner aria-hidden="true" /> : null}
      </Button>
      <Button
        type="button"
        size="sm"
        variant="outline"
        disabled={pending !== null}
        aria-busy={pending === 'sign-out'}
        onClick={() => void recover('sign-out')}
      >
        <Trans>Sign out</Trans>
        {pending === 'sign-out' ? <Spinner aria-hidden="true" /> : null}
      </Button>
    </div>
  )
}
