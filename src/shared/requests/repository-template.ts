import { repositoryNameIssue } from '#/shared/repository-name'
import { REPOSITORY_TEMPLATES } from '#/shared/repository-templates'
import { parseRepositorySearch } from '#/shared/repository-search'

export function parseTemplateCopy(input: unknown) {
  if (typeof input !== 'object' || input === null) {
    throw new Error('Invalid template request')
  }
  const value = input as Record<string, unknown>
  const account = parseRepositorySearch({ account: value.account }).account
  const template = REPOSITORY_TEMPLATES.find(
    (candidate) => candidate.repository === value.template,
  )
  if (!template) throw new Error('Invalid project template')
  if (typeof value.name !== 'string' || repositoryNameIssue(value.name))
    throw new Error('Invalid repository name')
  if (value.private !== undefined && typeof value.private !== 'boolean')
    throw new Error('Invalid repository visibility')
  const [templateOwner, templateRepo] = template.repository.split('/') as [
    string,
    string,
  ]
  return {
    account,
    name: value.name,
    private: value.private === true,
    templateOwner,
    templateRepo,
  }
}
