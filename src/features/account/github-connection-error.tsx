import { useLocation } from '@tanstack/react-router'
import { Trans, useLingui } from '@lingui/react/macro'

export function GitHubConnectionError() {
  const { t } = useLingui()
  const error = useLocation({
    select: ({ searchStr }) => {
      const params = new URLSearchParams(searchStr)
      return params.has('githubConnect') ? params.get('error') : null
    },
  })

  if (!error) return null
  let message
  if (error === 'email_does_not_match')
    message = t`Your GitHub email address must match your Pages CMS email address.`
  else if (error === 'account_already_linked_to_different_user')
    message = t`This GitHub account is already connected to another Pages CMS account.`
  else if (error === 'email_not_verified')
    message = t`Your sign-in provider did not confirm a verified email address. Verify your email with that provider and try again.`
  else message = t`Could not connect GitHub. Try again.`

  return (
    <p role="alert" className="mt-1 text-sm text-destructive">
      {message}{' '}
      <a
        className="underline underline-offset-4"
        href="https://pagescms.org/docs/guides/connect-github/"
        target="_blank"
        rel="noopener noreferrer"
      >
        <Trans>Learn more</Trans>
      </a>
    </p>
  )
}
