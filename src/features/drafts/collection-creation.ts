import type { getCollection } from '#/client/api/collections'
import type { readEntry } from '#/client/api/entries'
import { getGitFileName } from '#/shared/git-path'
import { getEntryTitle } from '#/features/editor/entry-title'
import { initializeStructuredContent } from '#/lib/field-values'
import { isContentField } from '#/lib/content-field'
import type { JsonValue } from '#/shared/json'
import { contentDraftKey, writeDraft } from './draft-store'
import type { DraftTarget } from './draft-store'

type Collection = Awaited<ReturnType<typeof getCollection>>['collection']

export function collectionCreationDraft(collection: Collection) {
  const fields = Array.isArray(collection.fields)
    ? collection.fields.filter(isContentField)
    : []
  const localized = collection.i18n?.scheme === 'fields' && collection.localized
  const content = localized
    ? {}
    : collection.list
      ? ([] as JsonValue[])
      : initializeStructuredContent(fields)
  const schema = collection.i18n
    ? {
        fields: collection.fields,
        i18n: collection.i18n,
        localized: collection.localized,
      }
    : (collection.fields ?? [])
  return { initialValue: { content, source: '', filename: '' }, fields, schema }
}

export async function duplicateEntryDraft(
  entry: Awaited<ReturnType<typeof readEntry>>,
  collection: Collection,
  target: DraftTarget,
  account: string,
  source: string,
  createHref: string,
) {
  if (!entry.sha) throw new Error('File not found')
  const { initialValue, schema } = collectionCreationDraft(collection)
  const value =
    entry.mode === 'raw'
      ? { ...initialValue, source: entry.source }
      : { ...initialValue, content: entry.content }
  const id = crypto.randomUUID()
  const key = contentDraftKey(account, source, target, id)
  const url = new URL(createHref, window.location.origin)
  url.searchParams.set('draft', id)
  const href = url.pathname + url.search
  await writeDraft(
    {
      key,
      schema: JSON.stringify(schema),
      baseSha: null,
      base: { value: initialValue },
      value,
      summary: {
        key,
        account,
        source,
        target,
        href,
        updatedAt: Date.now(),
        title: getEntryTitle({
          content: value.content,
          filename: getGitFileName(entry.path),
          primaryField: collection.primaryField,
          schema: collection,
          locale: collection.locale ?? undefined,
        }),
      },
    },
    0,
  )
  return href
}
