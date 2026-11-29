import { useCallback, useRef } from 'react'
import { useLingui } from '@lingui/react/macro'
import { useQueryClient } from '@tanstack/react-query'
import { useRouter } from '@tanstack/react-router'
import { readEntry } from '#/client/api/entries'
import type { getCollection } from '#/client/api/collections'
import { collectionQueryOptions } from '#/client/queries/content'
import { repositoryQueryOptions } from '#/client/queries/repository'
import { authenticationQueryOptions } from '#/client/queries/session'
import { assertOperationAccount } from '#/features/pending-writes/account-operation'
import { canonicalEntryPath } from '#/lib/i18n'
import { notifyError } from '#/lib/notifications'
import { externalRepositoryId } from '#/lib/repository-identity'
import {
  collectionDirectoryPath,
  findContentSchema,
} from '#/shared/configuration-content'
import { getGitParentPath } from '#/shared/git-path'
import { duplicateEntryDraft } from './collection-creation'

type Collection = Awaited<ReturnType<typeof getCollection>>['collection']

export function useDuplicateEntry(
  coordinates: Parameters<typeof collectionQueryOptions>[0],
  locale?: string,
  listing?: Collection,
) {
  const client = useQueryClient()
  const router = useRouter()
  const pending = useRef(false)
  const { t } = useLingui()
  const failure = t({ message: 'Could not duplicate entry.' })
  return useCallback(
    async ({ path }: { path: string }) => {
      const account = client.getQueryData(authenticationQueryOptions().queryKey)
        ?.user?.id
      if (!account || pending.current) return
      pending.current = true
      const origin = router.state.location.href
      try {
        const { owner, repo, branch, name } = coordinates
        const workspace = await client.ensureQueryData(
          repositoryQueryOptions(coordinates),
        )
        const params = {
          owner,
          repo,
          branch,
          name,
          repoId: externalRepositoryId(workspace.repository.id),
          source: workspace.source,
        }
        assertOperationAccount(client, account)
        const entry = await readEntry({ ...params, path })
        if (!entry.operations.create || !entry.sha)
          throw new Error('Creating this content is disabled')
        const schema =
          workspace.configuration?.object &&
          findContentSchema(workspace.configuration.object, name)
        if (schema?.type !== 'collection')
          throw new Error('Collection not found')
        const canonical = canonicalEntryPath(schema, path)
        const template =
          typeof schema.filename === 'string' ? schema.filename : ''
        let parent = template.startsWith('/')
          ? collectionDirectoryPath(schema)
          : getGitParentPath(canonical)
        // The create form reapplies the template's folders beneath the selected parent.
        const depth = template.split('/').length - 1
        for (let i = 0; i < depth && parent !== schema.path; i++) {
          parent = getGitParentPath(parent)
        }
        const language =
          entry.i18n?.scheme === 'files' ? (entry.locale ?? undefined) : locale
        const collection =
          listing ??
          (
            await client.ensureQueryData(
              collectionQueryOptions({
                ...params,
                path: parent === schema.path ? undefined : parent,
                locale: language,
              }),
            )
          ).collection
        if (!collection.operations.create)
          throw new Error('Creating this content is disabled')
        const createHref = router.buildLocation({
          to: '/github/$owner/$repo/$branch/collection/$name/new',
          params,
          search: {
            parent: parent === schema.path ? undefined : parent,
            locale: language,
          },
        }).href
        assertOperationAccount(client, account)
        if (origin !== router.state.location.href) return
        const target = {
          ...params,
          parent,
          ...(entry.i18n?.scheme === 'files' && language
            ? { locale: language }
            : {}),
        }
        const href = await duplicateEntryDraft(
          entry,
          collection,
          target,
          account,
          params.source,
          createHref,
        )
        assertOperationAccount(client, account)
        if (origin === router.state.location.href)
          await router.navigate({ to: href })
      } catch (error) {
        notifyError(error, failure, { account })
      } finally {
        pending.current = false
      }
    },
    [client, coordinates, failure, listing, locale, router],
  )
}
