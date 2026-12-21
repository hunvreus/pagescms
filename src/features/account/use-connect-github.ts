import { useState } from 'react'
import { useLingui } from '@lingui/react/macro'
import { notifyError } from '#/lib/notifications'

export function useConnectGithub(userId: string, callbackURL: string) {
  const { t: _t } = useLingui()
  const [connecting, setConnecting] = useState(false)

  async function connectGithub() {
    setConnecting(true)
    try {
      const { authClient } = await import('#/client/api/auth')
      const failure = new URL(callbackURL, window.location.origin)
      failure.searchParams.set('githubConnect', 'true')
      const result = await authClient.linkSocial({
        provider: 'github',
        callbackURL,
        errorCallbackURL: failure.pathname + failure.search + failure.hash,
        disableRedirect: true,
      })
      if (result.error) throw result.error
      if (!result.data.url) throw new Error('OAuth authorization URL missing')
      window.location.assign(result.data.url)
    } catch {
      notifyError(
        null,
        _t({ message: 'GitHub connection is temporarily unavailable.' }),
        {
          account: userId,
        },
      )
      setConnecting(false)
    }
  }

  return { connecting, connectGithub }
}
