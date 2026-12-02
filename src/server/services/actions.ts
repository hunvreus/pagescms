import {
  loadRecentActionRuns,
  loadRepositoryActions,
  readActionRunStatuses,
  dispatchRepositoryAction,
  readActionRunName,
  manageRepositoryAction,
} from '#/server/actions/actions'
import { actionRunTrackingUnavailable } from '#/lib/actions'
import { resolveRepositoryPrincipal } from '#/server/access/repository-policy'
import { containsControlCharacter, normalizeGitPath } from '#/shared/git-path'
import { repositoryTenant } from '#/server/services/context'

import type {
  AccessDiscoveryDecision,
  AccessGrant,
  AccessRequest,
} from '#/server/access/policy'
import type { RepositoryUser } from '#/server/repository/repositories'
import type { ServiceContext, ServiceUser } from '#/server/services/context'
import type {
  actionHistoryRequest,
  managementRequest,
} from '#/shared/requests/action'

export type ActionCoordinates = {
  owner: string
  repo: string
  repoId?: string
  branch: string
}

export type ActionContextType =
  'repository' | 'collection' | 'entry' | 'file' | 'media'

export async function actionAccessRequest(
  data: ActionCoordinates & { actionName?: string },
  operation:
    | 'repository.read'
    | 'action.read'
    | 'action.run'
    | 'action.cancel'
    | 'action.rerun',
  services: Pick<ServiceContext, 'repositoryAccess'>,
  user: RepositoryUser,
): Promise<AccessRequest> {
  return {
    operation,
    principal: await resolveRepositoryPrincipal(
      services.repositoryAccess,
      user,
      data,
    ),
    tenant: repositoryTenant(data),
    target: { repository: data, branch: data.branch },
    ...(typeof data.actionName === 'string'
      ? { facts: { action: data.actionName } }
      : {}),
  }
}

function actionVisible(decision: AccessDiscoveryDecision, name: string) {
  return (
    decision.visibility === 'all' ||
    (decision.visibility === 'filtered' &&
      decision.resources.some(
        (resource) => resource.type === 'action' && resource.name === name,
      ))
  )
}

function canManage(
  request: AccessRequest,
  grant: AccessGrant | undefined,
  operation: 'action.cancel' | 'action.rerun',
) {
  return (
    request.principal.type === 'user' ||
    grant?.delegatedOperations?.includes(operation) === true
  )
}

async function canRerunAction(
  services: ServiceContext,
  { principal, tenant, target }: AccessRequest,
  name: string,
) {
  if (!services.access.hasPolicy) return principal.type === 'user'
  // Management controls use the repository.read grant and action-specific discovery.
  const readRequest = {
    principal,
    tenant,
    target,
    operation: 'repository.read',
  } as const
  try {
    const grant = await services.access.authorize(readRequest)
    if (!canManage(readRequest, grant, 'action.rerun')) return false
    const decision = await services.access.discover({
      principal,
      tenant,
      target,
      operation: 'action.rerun',
      resources: [{ type: 'action', name }],
    })
    return actionVisible(decision, name)
  } catch {
    // Unknown rerun eligibility must not block an independently authorized mutation.
    return false
  }
}

/** Lists configured actions and runs visible to the current principal. */
export async function readActions(
  services: ServiceContext,
  user: ServiceUser,
  data: ActionCoordinates & {
    includeRuns?: boolean
    action?: string
    runIds?: number[]
  },
) {
  const accessRequest = await actionAccessRequest(
    data,
    'repository.read',
    services,
    user,
  )
  const admittedRepoId =
    accessRequest.principal.type === 'anonymous'
      ? undefined
      : accessRequest.principal.repositoryIdentity?.externalId
  return services.access.execute(accessRequest, async (grant) => {
    const result = await (
      data.runIds ? readActionRunStatuses : loadRepositoryActions
    )({
      allowCollaboratorExecution:
        grant?.delegatedOperations?.includes('action.rerun') === true,
      database: services.database,
      cacheDatabase: services.cacheDatabase,
      repositoryAccess: services.repositoryAccess,
      user,
      ...data,
      isRepositoryManager: accessRequest.principal.type === 'user',
      repoId: admittedRepoId ?? data.repoId,
      runIds: data.runIds ?? [],
    })
    const resources = [
      ...new Set([
        ...result.actions.map((action) => action.name),
        ...result.runs.map((run) => run.actionName),
      ]),
    ].map((name) => ({ type: 'action' as const, name }))
    // Resource discovery and explicit run capabilities are separate policy gates.
    // Resolve independent decisions together without assuming custom policies equate them.
    const [discovery, ...capabilities] = await Promise.all([
      services.access.discover({
        principal: accessRequest.principal,
        tenant: accessRequest.tenant,
        target: accessRequest.target,
        resources: result.actions.map((action) => ({
          type: 'action',
          name: action.name,
        })),
      }),
      ...(['action.read', 'action.cancel', 'action.rerun'] as const).map(
        (operation) =>
          services.access.discover({
            principal: accessRequest.principal,
            tenant: accessRequest.tenant,
            target: accessRequest.target,
            operation,
            resources,
          }),
      ),
    ])
    const readableRuns = result.runs
      .filter((run) => actionVisible(capabilities[0], run.actionName))
      .map((run) => ({
        ...run,
        canCancel:
          run.canCancel &&
          canManage(accessRequest, grant, 'action.cancel') &&
          actionVisible(capabilities[1], run.actionName),
        canRerun:
          run.canRerun &&
          canManage(accessRequest, grant, 'action.rerun') &&
          actionVisible(capabilities[2], run.actionName),
      }))
    if (data.runIds || discovery.visibility === 'all')
      return { ...result, runs: readableRuns }
    const visible = new Set(
      discovery.visibility === 'filtered'
        ? discovery.resources.map((resource) => resource.name)
        : [],
    )
    return {
      actions: result.actions.filter((action) => visible.has(action.name)),
      runs: readableRuns.filter((run) => visible.has(run.actionName)),
    }
  })
}

export async function readRecentActionRuns(
  services: ServiceContext,
  user: ServiceUser,
  data: ReturnType<typeof actionHistoryRequest>,
) {
  const request = await actionAccessRequest(
    data,
    'repository.read',
    services,
    user,
  )
  await services.access.authorize(request)
  await services.access.authorize({
    ...request,
    operation: 'action.read',
    facts: { action: data.actionName },
  })
  const visibility = await services.access.discover({
    principal: request.principal,
    tenant: request.tenant,
    target: request.target,
    operation: 'action.read',
    resources: [{ type: 'action', name: data.actionName }],
  })
  if (!actionVisible(visibility, data.actionName)) return []
  const { type, name, path } = data
  if (type !== 'repository') {
    await services.access.authorize({
      ...request,
      operation:
        type === 'media'
          ? 'media.read'
          : type === 'collection'
            ? 'collection.read'
            : 'entry.read',
      target: {
        ...request.target,
        ...(type === 'media' ? { media: name } : { collection: name }),
        path,
      },
    })
  }
  return loadRecentActionRuns({
    ...data,
    repoId:
      request.principal.type === 'anonymous'
        ? undefined
        : (request.principal.repositoryIdentity?.externalId ?? data.repoId),
    database: services.database,
    cacheDatabase: services.cacheDatabase,
    repositoryAccess: services.repositoryAccess,
    user,
    context: { type, name, path, data: {} },
  })
}

export async function runRepositoryAction(
  services: ServiceContext,
  user: ServiceUser,
  data: ActionCoordinates & {
    actionName: string
    inputs: Record<string, unknown>
    context?: {
      type: ActionContextType
      name: string | null
      path: string | null
      data: Record<string, unknown>
    }
  },
) {
  const accessRequest = await actionAccessRequest(
    data,
    'action.run',
    services,
    user,
  )
  const admittedRepoId =
    accessRequest.principal.type === 'anonymous'
      ? undefined
      : accessRequest.principal.repositoryIdentity?.externalId
  return services.access.execute(accessRequest, async () => {
    const context = data.context ?? {
      type: 'repository' as const,
      name: null,
      path: null,
      data: {},
    }
    if (context.name && containsControlCharacter(context.name))
      throw new Error('Invalid action context')
    const canRerun = await canRerunAction(
      services,
      accessRequest,
      data.actionName,
    )
    const run = await dispatchRepositoryAction({
      database: services.database,
      cacheDatabase: services.cacheDatabase,
      repositoryAccess: services.repositoryAccess,
      user,
      ...data,
      allowCollaboratorExecution:
        accessRequest.principal.type === 'collaborator',
      context: {
        ...context,
        path: context.path === null ? null : normalizeGitPath(context.path),
      },
      repoId: admittedRepoId ?? data.repoId,
    })
    return {
      ...run,
      canRerun: canRerun && run.conclusion !== actionRunTrackingUnavailable,
    }
  })
}

export async function manageActionRun(
  services: ServiceContext,
  user: ServiceUser,
  data: ReturnType<typeof managementRequest>,
) {
  const principal = await resolveRepositoryPrincipal(
    services.repositoryAccess,
    user,
    data,
  )
  const scopedData = {
    ...data,
    repoId:
      principal.type === 'anonymous'
        ? data.repoId
        : (principal.repositoryIdentity?.externalId ?? data.repoId),
  }
  const actionName = await readActionRunName(services.database, scopedData)
  const accessRequest = await actionAccessRequest(
    { ...scopedData, actionName },
    data.intent === 'cancel' ? 'action.cancel' : 'action.rerun',
    services,
    user,
  )
  return services.access.execute(accessRequest, async (grant) => {
    const canRerun = await canRerunAction(services, accessRequest, actionName)
    const run = await manageRepositoryAction({
      allowCollaboratorExecution:
        grant?.delegatedOperations?.includes(
          data.intent === 'cancel' ? 'action.cancel' : 'action.rerun',
        ) === true,
      database: services.database,
      cacheDatabase: services.cacheDatabase,
      repositoryAccess: services.repositoryAccess,
      user,
      ...scopedData,
    })
    return {
      ...run,
      canRerun: canRerun && run.conclusion !== actionRunTrackingUnavailable,
    }
  })
}
