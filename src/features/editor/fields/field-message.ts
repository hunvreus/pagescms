import { msg } from '@lingui/core/macro'
import { record } from '#/lib/i18n'
import type { I18n } from '@lingui/core'
import type { FieldIssue } from '#/lib/field-values'

function location(i18n: I18n, path: string, fields: unknown[]) {
  return path.split('.').map((part) => {
    const field = fields.filter(record).find((item) => item.name === part)
    if (field) {
      fields = Array.isArray(field.fields)
        ? field.fields
        : Array.isArray(field.blocks)
          ? field.blocks
              .filter(record)
              .flatMap((block) =>
                Array.isArray(block.fields) ? block.fields : [],
              )
          : []
      return typeof field.label === 'string' && field.label ? field.label : part
    }
    if (/^\d+$/.test(part)) {
      const number = Number(part) + 1
      return i18n._(msg`Item ${number}`)
    }
    return part
  })
}

// Keep server diagnostics and focus paths intact. Only the editor knows
// whether a message is beside its control or needs a location.
export function fieldMessage(
  i18n: I18n,
  { path, message }: FieldIssue,
  fields: unknown[],
  control?: string,
) {
  const label =
    control === path
      ? ''
      : location(i18n, path, fields)
          .slice(control ? control.split('.').length : 0)
          .join(' → ')
  if (
    message.startsWith(path + ': ') ||
    message === path + ' has an invalid format'
  ) {
    const custom = message.startsWith(path + ': ')
      ? message.slice(path.length + 2)
      : ''
    const text = custom.trim() ? custom : i18n._(msg`Invalid format`)
    return { message: label ? label + ': ' + text : text, literal: true }
  }
  if (!message.startsWith(path + ' ')) return { message }
  const detail = message.slice(path.length)
  if (!label && detail === ' is required')
    return { message: i18n._(msg`Required`), literal: true }
  return { message: (label || i18n._(msg`This field`)) + detail }
}
