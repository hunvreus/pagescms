import { useLingui } from '@lingui/react'
import { LoadError } from '#/components/operation-error'
import { GitHubReconnectActions } from '#/features/account/github-reconnect-actions'
import { localizeErrorMessage } from '#/i18n/errors'
import {
  GitHubCredentialError,
  GITHUB_RECONNECT_REQUIRED,
} from '#/shared/github-auth-error'

export function ProjectLoadError({
  error,
  message,
  stale,
  onRetry,
  retrying,
}: {
  error: Error | null
  message: string
  stale: boolean
  onRetry: () => void
  retrying: boolean
}) {
  const { i18n } = useLingui()
  const reconnect =
    error instanceof GitHubCredentialError &&
    error.code === GITHUB_RECONNECT_REQUIRED
  return (
    <>
      <LoadError
        error={error}
        message={
          reconnect ? localizeErrorMessage(i18n, error.message) : message
        }
        stale={stale}
        onRetry={reconnect ? undefined : onRetry}
        retrying={retrying}
      />
      {reconnect && (
        <GitHubReconnectActions retry={onRetry} retrying={retrying} />
      )}
    </>
  )
}
