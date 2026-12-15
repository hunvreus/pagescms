import { useState } from 'react'
import { useLingui } from '@lingui/react/macro'
import { notifyError } from '#/lib/notifications'

export function useConnectGithub(userId: string, callbackURL: string) {
  const { t: _t } = useLingui()
  const [connecting, setConnecting] = useState(false)

  async function connectGithub() {
    setConnecting(true)
    try {
      const { signIn } = await import('#/client/api/auth')
      const result = await signIn.social({
        provider: 'github',
        callbackURL,
        errorCallbackURL: callbackURL,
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
