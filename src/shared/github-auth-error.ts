export const GITHUB_RECONNECT_REQUIRED = 'github_reconnect_required'

export class GitHubReconnectRequiredError extends Error {
  constructor() {
    super('GitHub credentials have expired. Reconnect GitHub.')
  }
}
