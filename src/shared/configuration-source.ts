import { configurationNameIssues } from '#/shared/configuration-names'
import { configurationForValidation } from '#/shared/configuration-compatibility'
import { readYamlSource, sourceNode } from '#/shared/configuration-yaml'
import { isRecord } from '#/shared/json'
import type { SourceNode } from '#/shared/configuration-yaml'
import type { ZodIssue, ZodType } from 'zod'

import {
  configurationLocalizationIssue,
  configurationShapeSchema,
  DeploymentConfigurationSchema,
} from '#/shared/configuration-schema'

export type ConfigurationSourceDiagnostic = Readonly<{
  severity: 'error' | 'warning'
  code: string
  from: number | null
  to: number | null
  message: string
}>

function diagnosticRange(root: SourceNode | undefined, path: PropertyKey[]) {
  const node = sourceNode(root, path, { nearest: true })
  return { from: node?.from ?? null, to: node?.to ?? null }
}

function valueAtPath(value: unknown, path: PropertyKey[]) {
  for (const key of path) {
    if (!value || typeof value !== 'object' || !Object.hasOwn(value, key))
      return undefined
    value = (value as Record<PropertyKey, unknown>)[key]
  }
  return value
}

function diagnosticPath(
  path: PropertyKey[],
  original: unknown,
  projected: unknown,
) {
  const templates = path.findIndex(
    (part, index) => part === 'templates' && path[index - 1] === 'commit',
  )
  if (templates === -1) return path

  const commitPath = path.slice(0, templates)
  const commit = valueAtPath(original, commitPath)
  if (!isRecord(commit) || !isRecord(commit.message)) return path
  const normalized = valueAtPath(projected, commitPath)
  if (
    isRecord(normalized) &&
    normalized.templates === commit.message &&
    normalized.templates !== commit.templates
  )
    return [...commitPath, 'message', ...path.slice(templates + 1)]
  return path
}

export type ParsedConfigurationSource = Readonly<{
  configuration: unknown
  diagnostics: readonly ConfigurationSourceDiagnostic[]
}>

/**
 * Parses `.pages.yml` without applying product validation or defaults.
 */
export function parseConfigurationSource(
  source: string,
): ParsedConfigurationSource {
  return readConfigurationSource(source).parsed
}

function readConfigurationSource(source: string) {
  const { root, configuration, diagnostics } = readYamlSource(source)
  return { document: root, parsed: { configuration, diagnostics } }
}

export function validateConfigurationSource(
  source: string,
  schema: ZodType = DeploymentConfigurationSchema,
): ParsedConfigurationSource {
  const { document, parsed } = readConfigurationSource(source)
  if (
    parsed.diagnostics.some(
      ({ code }) =>
        !['UNRESOLVED_ALIAS', 'CYCLIC_ALIAS', 'DUPLICATE_KEY'].includes(code),
    )
  )
    return parsed

  const { configuration: projected, componentIssues } =
    configurationForValidation(parsed.configuration)
  const shape = configurationShapeSchema(schema)
  const result = shape.safeParse(projected)
  const diagnostics: ConfigurationSourceDiagnostic[] = [
    ...parsed.diagnostics,
    ...componentIssues.map(({ path, message }) => ({
      severity: 'error' as const,
      code: 'custom',
      ...diagnosticRange(document, path),
      message,
    })),
  ]
  function visit(issue: ZodIssue) {
    const path = diagnosticPath(issue.path, parsed.configuration, projected)
    const range = diagnosticRange(document, path)
    if (
      parsed.diagnostics.some(
        (diagnostic) =>
          (diagnostic.code === 'UNRESOLVED_ALIAS' ||
            diagnostic.code === 'CYCLIC_ALIAS') &&
          diagnostic.from === range.from &&
          diagnostic.to === range.to,
      )
    )
      return
    if (issue.code === 'invalid_union' && issue.errors.length) {
      const rootIssues = issue.errors.flatMap((errors) =>
        errors.filter((child) => child.path.length === 0),
      )
      for (const errors of issue.errors) {
        for (const child of errors) {
          // Union branches report paths relative to this union in Zod 4.
          if (child.path.length)
            visit({ ...child, path: [...issue.path, ...child.path] })
        }
      }
      if (rootIssues.length === issue.errors.length) {
        diagnostics.push({
          severity: 'error',
          code: issue.code,
          ...range,
          message: rootIssues.at(-1)!.message,
        })
      }
      return
    }
    if (issue.code === 'unrecognized_keys') {
      const node = sourceNode(document, path)
      for (const key of issue.keys) {
        const keyNode = node?.keys?.get(key)?.key
        if (keyNode) {
          diagnostics.push({
            severity: 'warning',
            code: issue.code,
            from: keyNode.from,
            to: keyNode.to,
            message: `Property '${key}' isn't valid and will be ignored.`,
          })
        }
      }
      return
    }
    diagnostics.push({
      severity: 'error',
      code: issue.code,
      ...range,
      message: issue.message,
    })
  }
  if (!result.success) {
    result.error.issues.forEach(visit)
    // Strict unknown-key issues can prevent schema refinements from running.
    for (const issue of configurationNameIssues(parsed.configuration)) {
      if (
        !diagnostics.some((diagnostic) => diagnostic.message === issue.message)
      ) {
        diagnostics.push({
          severity: 'error',
          code: 'custom',
          ...diagnosticRange(document, issue.path),
          message: issue.message,
        })
      }
    }
  }
  // Runtime localization rules depend on the actual inherited field tree.
  if (
    shape !== schema &&
    !diagnostics.some(({ severity }) => severity === 'error')
  ) {
    const issue = configurationLocalizationIssue(parsed.configuration)
    if (issue) visit(issue)
  }
  return { configuration: parsed.configuration, diagnostics }
}
