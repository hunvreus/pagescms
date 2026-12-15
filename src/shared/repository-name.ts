export const REPOSITORY_NAME_TAKEN =
  'A repository with this name already exists in this account.'

export function repositoryNameIssue(name: string) {
  if (!name || name.length > 100) return 'length'
  if (/[^a-zA-Z0-9_.-]/.test(name)) return 'characters'
  if (
    name.startsWith('.') ||
    name.endsWith('.') ||
    name.includes('..') ||
    /\.git$/i.test(name)
  )
    return 'dots'
}
