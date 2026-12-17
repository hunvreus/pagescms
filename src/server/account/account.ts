import type { Database } from '#/server/db/client'
import type { userTable } from '#/server/db/schema'
import type {
  RepositoryService,
  RepositoryUser,
} from '../repository/repositories'
import type { ProfileUpdate } from '#/lib/profile'
import { mergeRepositoryAccounts } from '../repository/repositories'

import { executeAtomic } from '#/server/db/core'
import { decodePicture } from '#/lib/profile'
import { readAccountPreferences } from './preferences'

export async function loadAccountSettings(input: {
  database: Database
  repositories: RepositoryService
  user: RepositoryUser & { name: string; image: string | null }
  githubClientId?: string
  githubAppName?: string
  isAdmin: boolean
}) {
  const [{ installations, githubAccountId }, preferences] = await Promise.all([
    input.repositories.getGitHubInstallations(input.user.id),
    readAccountPreferences(input.database, input.user.id),
  ])
  const githubConnected = githubAccountId !== null
  return {
    user: input.user,
    preferences,
    githubConnected,
    githubAccountId,
    githubAvailable: Boolean(input.githubClientId),
    githubAppInstallAvailable: Boolean(input.githubAppName),
    isAdmin: input.isAdmin,
    githubManageUrl: input.githubClientId
      ? `https://github.com/settings/connections/applications/${input.githubClientId}`
      : null,
    accounts: mergeRepositoryAccounts(installations, []),
  }
}

export async function updateAccountProfile(
  database: Database,
  userId: string,
  profile: ProfileUpdate,
) {
  const now = Date.now()
  const version = profile.image ? crypto.randomUUID().replaceAll('-', '') : null
  const statements = []
  if (profile.image !== undefined) {
    statements.push(
      profile.image
        ? {
            sql: `INSERT INTO user_avatar (user_id,version,data) VALUES (?,?,?)
        ON CONFLICT(user_id) DO UPDATE SET version=excluded.version, data=excluded.data, legacy_image=NULL`,
            args: [userId, version, decodePicture(profile.image).buffer],
          }
        : { sql: 'DELETE FROM user_avatar WHERE user_id = ?', args: [userId] },
    )
  }
  statements.push({
    sql: `UPDATE user SET name = ?, ${profile.image !== undefined ? 'image = ?,' : ''} updated_at = ?, onboarding_completed_at = coalesce(onboarding_completed_at, ?) WHERE id = ? RETURNING name, image`,
    args: [
      profile.name,
      ...(profile.image !== undefined
        ? [version ? '/api/avatars/' + version : null]
        : []),
      now,
      now,
      userId,
    ],
  })
  const result = await executeAtomic(database, statements)
  const user = result.at(-1)?.rows[0] as
    Pick<typeof userTable.$inferSelect, 'name' | 'image'> | undefined
  if (!user) throw new Error('Account not found')
  return user
}
