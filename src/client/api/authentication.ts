import { readStartupApi } from './startup'
import type { AuthenticationState } from '#/lib/authentication'

export async function readAuthenticationState(
  signal?: AbortSignal,
): Promise<AuthenticationState> {
  return readStartupApi<AuthenticationState>('/api/session', signal)
}
