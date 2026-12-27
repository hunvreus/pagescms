import { setupI18n } from '@lingui/core'
import { expect, it } from 'vitest'
import { structuredContentIssues } from '#/lib/field-values'
import { messages } from '#/locales/en/messages.po'
import { fieldMessage } from './field-message'

const i18n = setupI18n({ locale: 'en', messages: { en: messages } })
const fields = [
  {
    name: 'In_their_words',
    label: 'In their words',
    type: 'object',
    list: true,
    fields: [
      {
        name: 'quote_text',
        label: 'Quote',
        type: 'string',
        required: true,
        pattern: { regex: '^A', message: 'Start with A.' },
      },
    ],
  },
]
const path = 'In_their_words.0.quote_text'

it('reserves the labeled path for errors without a visible control', () => {
  const [issue] = structuredContentIssues(fields, {
    In_their_words: [{ quote_text: '' }],
  })
  expect(fieldMessage(i18n, issue, fields, path).message).toBe('Required')
  expect(fieldMessage(i18n, issue, fields).message).toBe(
    'In their words → Item 1 → Quote is required',
  )
  expect(issue.path).toBe(path)
})
it('keeps custom validation copy literal beside its control', () => {
  const [issue] = structuredContentIssues(fields, {
    In_their_words: [{ quote_text: 'B' }],
  })
  expect(fieldMessage(i18n, issue, fields, path)).toEqual({
    message: 'Start with A.',
    literal: true,
  })
})
it('distinguishes multiple errors sharing a control', () => {
  expect(
    fieldMessage(
      i18n,
      { path: 'tags.1', message: 'tags.1 must be unique' },
      [],
      'tags',
    ).message,
  ).toBe('Item 2 must be unique')
})

it('localizes both inline and summarized errors in French', async () => {
  const { messages: fr } = await import('#/locales/fr/messages.po')
  const { errors } = await import('#/i18n/known-errors')
  const { localizeErrorMessage, registerErrorTranslations } =
    await import('#/i18n/errors')
  const french = setupI18n({ locale: 'fr', messages: { fr } })
  registerErrorTranslations(french, errors)
  const issue = { path, message: path + ' is required' }
  expect(fieldMessage(french, issue, fields, path).message).toBe('Obligatoire')
  expect(
    localizeErrorMessage(french, fieldMessage(french, issue, fields).message),
  ).toBe('In their words → Élément 1 → Quote est requis')
})

it('looks up child labels from the root before dropping the parent label', () => {
  const issue = { path, message: path + ' is required' }
  expect(fieldMessage(i18n, issue, fields, 'In_their_words').message).toBe(
    'Item 1 → Quote is required',
  )
  expect(
    fieldMessage(i18n, { path, message: path + ':  ' }, fields, path).message,
  ).toBe('Invalid format')
})
