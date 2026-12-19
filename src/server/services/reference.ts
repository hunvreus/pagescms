import { repositoryTenant } from '#/server/services/context'
import { resolveRepositoryPrincipal } from '#/server/access/repository-policy'
import { loadReferenceOptions } from '#/server/content/reference'
import type { RequestServices } from '#/server/context'
import type { parseReferenceRequest } from '#/shared/requests/reference'
import type { serviceUserFromSession } from '#/server/services/context'

export async function readReferenceOptions(
  services: RequestServices,
  user: ReturnType<typeof serviceUserFromSession>,
  data: ReturnType<typeof parseReferenceRequest>,
) {
  const principal = await resolveRepositoryPrincipal(
    services.repositoryAccess,
    user,
    data,
  )
  const tenant = repositoryTenant(data)
  const target = {
    repository: data,
    branch: data.branch,
    collection: data.collection,
  }
  return services.access.execute(
    { operation: 'reference.read', principal, tenant, target },
    () =>
      loadReferenceOptions({
        database: services.cacheDatabase,
        repositoryAccess: services.repositoryAccess,
        user,
        ...data,
        authorizeFile: async (path) => {
          await services.access.authorize({
            operation: 'entry.read',
            principal,
            tenant,
            target: { ...target, path },
          })
        },
      }),
  )
}
