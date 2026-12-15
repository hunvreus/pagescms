import {
  findRepositoryTemplate,
  installationState,
} from '#/shared/repository-templates'
import type { RequestServices } from '#/server/context'

export function githubAppInstall(
  services: RequestServices,
  templateId?: string,
) {
  const appName = services.configuration.githubAppName
  if (!appName) {
    return Response.json(
      { error: 'GitHub App installation is not configured' },
      { status: 503 },
    )
  }
  const url = new URL(
    `https://github.com/apps/${encodeURIComponent(appName)}/installations/new`,
  )
  const template = findRepositoryTemplate(templateId)
  if (template) url.searchParams.set('state', installationState(template))
  return Response.redirect(url, 302)
}
