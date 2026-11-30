import { isRecord } from '#/shared/json'

type ConfigurationRecord = Record<string, unknown>

function mergeConfigurationRecords(
  base: ConfigurationRecord,
  override: ConfigurationRecord,
): ConfigurationRecord {
  const result = { ...base }

  for (const [key, overrideValue] of Object.entries(override)) {
    const baseValue = result[key]
    result[key] =
      isRecord(baseValue) && isRecord(overrideValue)
        ? mergeConfigurationRecords(baseValue, overrideValue)
        : overrideValue
  }

  return result
}

function resolveComponent(
  field: ConfigurationRecord,
  components: ConfigurationRecord,
  ancestors: readonly string[],
  nested: boolean,
): ConfigurationRecord {
  let result = { ...field }
  const componentKey = result.component

  if (typeof componentKey === 'string') {
    const definition = components[componentKey]
    delete result.component

    if (isRecord(definition)) {
      if (ancestors.includes(componentKey))
        throw new Error(
          `Circular component reference: ${[...ancestors, componentKey].join(' → ')}`,
        )
      const component = resolveComponent(
        definition,
        components,
        [...ancestors, componentKey],
        nested,
      )
      const originalName = result.name
      const componentType = component.type
      result = mergeConfigurationRecords(component, result)

      if (originalName !== undefined) result.name = originalName
      if (componentType !== undefined) result.type = componentType
    }
  }

  if (
    Array.isArray(result.fields) &&
    result.fields.length > 0 &&
    result.type === undefined
  ) {
    result.type = 'object'
  }

  if (!nested) return result

  if (Array.isArray(result.fields)) {
    result.fields = result.fields.map((nestedField) =>
      resolveComponentRecord(nestedField, components, ancestors),
    )
  }

  if (Array.isArray(result.blocks)) {
    result.blocks = result.blocks.map((block) =>
      resolveComponentRecord(block, components, ancestors),
    )
  }

  return result
}

export function resolveComponentRecord(
  value: unknown,
  components: ConfigurationRecord,
  ancestors: readonly string[] = [],
) {
  if (!isRecord(value)) {
    throw new Error('Configuration fields and blocks must be objects')
  }
  return resolveComponent(value, components, ancestors, true)
}

// Validation only needs inherited top-level properties. Component definitions
// and authored child fields are validated at their own source locations.
export function resolveComponentShape(
  field: ConfigurationRecord,
  components: ConfigurationRecord,
) {
  return resolveComponent(field, components, [], false)
}
