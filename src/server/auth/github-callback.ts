import { AsyncLocalStorage } from 'node:async_hooks'
import { isGitHubProfile, saveGitHubProfile } from '#/server/github/account'
import type { Database } from '#/server/db/client'

// Auth instances serve concurrent users. Keep the provider profile only in
// this callback, never on the auth instance or in the session cookie.
const callback = new AsyncLocalStorage<{
  profile?: Parameters<typeof saveGitHubProfile>[2]
  accountId?: string
}>()

export function withGitHubCallback<T>(run: () => T) {
  return callback.run({}, run)
}

export function rememberGitHubProfile(profile: unknown) {
  const state = callback.getStore()
  if (
    !state ||
    !isGitHubProfile(profile) ||
    !('id' in profile) ||
    typeof profile.id !== 'number' ||
    !Number.isSafeInteger(profile.id)
  )
    return
  const { login, name, avatar_url } = profile
  state.profile = { login, name, avatar_url }
  state.accountId = String(profile.id)
}

export async function syncCallbackProfile(database: Database, userId: string) {
  const state = callback.getStore()
  if (!state?.accountId || !state.profile) return false
  // Only update the profile when the session belongs to the same linked
  // GitHub account used by the regular sync path.
  return Boolean(
    await saveGitHubProfile(database, userId, state.profile, state.accountId),
  )
}
