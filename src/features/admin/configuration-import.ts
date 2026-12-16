import { CORE_SCHEMA, load } from 'js-yaml'
import { convertCmsConfiguration } from '#/shared/configuration-import'
import { validateConfigurationSource } from '#/shared/configuration-source'

export const importLimit = 256 * 1024

export function exceedsImportLimit(input: string) {
  return (
    input.length > importLimit ||
    new TextEncoder().encode(input).byteLength > importLimit
  )
}

export function importConfiguration(input: string) {
  if (exceedsImportLimit(input)) throw new Error('Configuration too large.')
  const config: unknown = load(input, { schema: CORE_SCHEMA, maxAliases: 0 })
  const { source, warnings } = convertCmsConfiguration(config)
  const issue = validateConfigurationSource(source).diagnostics.find(
    (item) => item.severity === 'error',
  )
  if (issue) throw new Error(issue.message)
  // Keep review notes visible in the editable draft without changing its data.
  return [
    ...warnings.map((message) => `# ${message.replace(/[\r\n]+/g, ' ')}`),
    source,
  ].join('\n')
}
