import type { RepositoryUser } from '#/server/repository/repositories'

export function activeCollaboratorMatch(
  user: Pick<RepositoryUser, 'id' | 'emailVerified' | 'email'>,
) {
  return {
    sql: 'pending = 0 AND (user_id = ? OR (? = 1 AND user_id IS NULL AND lower(email) = lower(?)))',
    args: [user.id, user.emailVerified === true ? 1 : 0, user.email],
  }
}
