import { revokeCollaborators } from './collaborators'
import { activeCollaboratorMatch } from './membership-match'
import { all, first } from '#/server/db/sql'
import type { Database } from '#/server/db/client'
import type { ServiceUser } from '#/server/services/context'

export interface SharedProject {
  id: number
  owner: string
  repo: string
  repoId: string
}

export function listSharedProjects(database: Database, user: ServiceUser) {
  const { sql, args } = activeCollaboratorMatch(user)
  return all<SharedProject>(
    database,
    `SELECT id, owner, repo, CAST(repo_id AS TEXT) AS repoId
    FROM collaborator WHERE ${sql}
    ORDER BY lower(owner), lower(repo), id`,
    args,
  )
}

export async function leaveSharedProject(
  database: Database,
  user: ServiceUser,
  id: number,
  waitUntil?: (promise: Promise<unknown>) => void,
) {
  const { sql, args } = activeCollaboratorMatch(user)
  const membership = await first<{ repoId: string; ownerId: string }>(
    database,
    `SELECT CAST(repo_id AS TEXT) AS repoId, CAST(owner_id AS TEXT) AS ownerId
    FROM collaborator WHERE id = ? AND ${sql}`,
    [id, ...args],
  )
  if (!membership) return null
  const removed = await revokeCollaborators(
    database,
    {
      sql: `id = ? AND repo_id = ? AND owner_id = ? AND ${sql}`,
      args: [id, membership.repoId, membership.ownerId, ...args],
    },
    user.name,
    user.image,
    user.id,
    waitUntil,
  )
  return removed ? membership : null
}
