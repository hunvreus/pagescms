// @vitest-environment jsdom
import { QueryClient } from '@tanstack/react-query'
import { afterEach, expect, it, vi } from 'vitest'
import { getActionRunStatuses } from '#/client/api/actions'
import { actionsQueryOptions } from '#/client/queries/repository'
import { actionRunTracking } from './action-run-tracking'

vi.mock('#/client/api/actions', { spy: true })

afterEach(() => vi.useRealTimers())

it('updates All actions and Publish after a status poll and preserves Preview history', async () => {
  vi.useFakeTimers()
  const client = new QueryClient()
  const branch = { owner: 'pagescms', repo: 'test', branch: 'main' }
  const allKey = actionsQueryOptions(branch).queryKey
  const publishKey = actionsQueryOptions(branch, true, 'publish').queryKey
  const previewKey = actionsQueryOptions(branch, true, 'preview').queryKey
  const started = '2026-01-01T00:00:00Z'
  const publish = {
    id: 2,
    actionName: 'publish',
    status: 'queued',
    conclusion: null,
    htmlUrl: null,
    workflowRunId: null,
    workflowRef: 'main',
    sha: 'abc',
    contextType: 'repository',
    contextName: null,
    contextPath: null,
    triggeredBy: { id: 'editor', name: 'Editor', email: null },
    canCancel: false,
    canRerun: false,
    createdAt: started,
    updatedAt: started,
    completedAt: null,
  }
  const preview = { ...publish, id: 1, actionName: 'preview' }
  const completed = {
    ...publish,
    status: 'completed',
    conclusion: 'success',
    completedAt: '2026-01-01T00:01:00Z',
  }
  client.setQueryData(allKey, { actions: [], runs: [publish, preview] })
  client.setQueryData(publishKey, { actions: [], runs: [publish] })
  client.setQueryData(previewKey, { actions: [], runs: [preview] })
  vi.mocked(getActionRunStatuses).mockResolvedValueOnce([
    { ...branch, runIds: [publish.id], runs: [completed] },
  ])

  const unwatch = actionRunTracking(client).watch(branch, [publish.id])
  try {
    await vi.advanceTimersByTimeAsync(15_000)
    expect(getActionRunStatuses).toHaveBeenCalledOnce()
    expect(client.getQueryData(allKey)?.runs).toEqual([completed, preview])
    expect(client.getQueryData(publishKey)?.runs).toEqual([completed])
    expect(client.getQueryData(previewKey)?.runs).toEqual([preview])
  } finally {
    unwatch()
    client.clear()
  }
})
