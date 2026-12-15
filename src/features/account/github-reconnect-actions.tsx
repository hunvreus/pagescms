import { useState } from 'react'
import { useQueryClient } from '@tanstack/react-query'
import { useLocation } from '@tanstack/react-router'
import { Trans, useLingui } from '@lingui/react/macro'

import { templateSearch } from '#/shared/repository-templates'
import { Button } from '#/components/ui/button'
import { Spinner } from '#/components/ui/spinner'

export function GitHubReconnectActions({
  retry,
  retrying,
}: {
  retry: () => Promise<void>
  retrying: boolean
}) {
  const { t } = useLingui()
  const queryClient = useQueryClient()
  const { callbackError, template } = useLocation({
    select: ({ searchStr }) => {
      const search = new URLSearchParams(searchStr)
      return {
        callbackError:
          search.get('githubReconnect') === 'true' ? search.get('error') : null,
        template: templateSearch(Object.fromEntries(search)).template,
      }
    },
  })
  const [pending, setPending] = useState<'reconnect' | 'sign-out' | null>(null)
  const busy = pending !== null || retrying

  async function recover(action: 'reconnect' | 'sign-out') {
    setPending(action)
    try {
      const { authClient } = await import('#/client/api/auth')
      if (action === 'reconnect') {
        const result = await authClient.linkSocial({
          provider: 'github',
          callbackURL: template ? `/?template=${template}` : '/',
          errorCallbackURL: template
            ? `/?githubReconnect=true&template=${template}`
            : '/?githubReconnect=true',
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
    <div className="flex flex-wrap items-center justify-center gap-2">
      {callbackError ? (
        <p className="mb-2 w-full text-sm text-destructive" role="alert">
          {callbackError === 'email_does_not_match'
            ? t`Your GitHub email address must match your Pages CMS email address.`
            : t`Could not reconnect GitHub. Try again.`}
        </p>
      ) : null}
      <Button
        type="button"
        size="sm"
        disabled={busy}
        aria-busy={retrying}
        onClick={() => void retry()}
      >
        <Trans>Try again</Trans>
        {retrying ? <Spinner aria-hidden="true" /> : null}
      </Button>
      <Button
        type="button"
        size="sm"
        variant="outline"
        disabled={busy}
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
        disabled={busy}
        aria-busy={pending === 'sign-out'}
        onClick={() => void recover('sign-out')}
      >
        <Trans>Sign out</Trans>
        {pending === 'sign-out' ? <Spinner aria-hidden="true" /> : null}
      </Button>
    </div>
  )
}
