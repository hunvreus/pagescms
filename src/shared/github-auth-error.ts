export const GITHUB_RECONNECT_REQUIRED = 'github_reconnect_required'
export const GITHUB_REFRESH_FAILED = 'github_refresh_failed'

export class GitHubCredentialError extends Error {
  readonly code: typeof GITHUB_RECONNECT_REQUIRED | typeof GITHUB_REFRESH_FAILED

  constructor(code: GitHubCredentialError['code']) {
    super(
      code === GITHUB_RECONNECT_REQUIRED
        ? 'GitHub credentials have expired. Reconnect GitHub.'
        : 'We couldn’t refresh your GitHub connection. Try again. If the problem persists, reconnect GitHub.',
    )
    this.code = code
  }
}
