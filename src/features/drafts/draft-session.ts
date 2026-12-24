import {
  discardDraft,
  readDraft,
  recordOpened,
  writeDraft,
} from './draft-store'
import type { ContentDraft, EntrySummary } from './draft-store'
import { equalMergeValue } from './merge-draft'
import { connectDraftReadCache, draftReadCache } from './draft-read-cache'

export function draftValueKind(value: unknown) {
  return Array.isArray(value) ? 'array' : value === null ? 'null' : typeof value
}

export function sameDraftValue(a: unknown, b: unknown) {
  return equalMergeValue(a, b)
}

export interface DraftState<T> {
  value: T
  // Latest loaded or confirmed values, used for dirty checks and discard.
  baseline: T
  baseSha: string | null
  // Original values at baseSha; these can predate the latest loaded version.
  base: { value: T }
  ready: boolean
  dirty: boolean
  pending: number
  error: unknown
  previous?: ContentDraft
  attentionRevision: number
  status: string
  savedAt: number | null
}

// Kept alive by the editor or a mutation, so acknowledgement still owns the
// latest edits when the editor unmounts or is reopened during the request.
export class DraftSession<T> {
  private listeners = new Set<() => void>()
  private chain: Promise<unknown> = Promise.resolve()
  private loading?: Promise<void>
  private revision = 0
  private persisted?: string
  private attempt?: ContentDraft<T>['pendingSave']
  private confirmedSha: string | null
  private owners = 0
  private timer?: ReturnType<typeof setTimeout>
  private detached = false
  private state: DraftState<T>

  constructor(
    readonly key: string,
    readonly schema: string,
    readonly summary: EntrySummary,
    value: T,
    sha: string | null,
    private title: (value: T) => string,
    private dispose: () => void,
  ) {
    this.confirmedSha = sha
    this.state = {
      value,
      baseline: value,
      baseSha: sha,
      base: { value },
      ready: false,
      dirty: false,
      pending: 0,
      error: null,
      attentionRevision: 0,
      status: 'Loading local draft…',
      savedAt: null,
    }
    connectDraftReadCache()
    const cached = draftReadCache.get(key)
    // Interrupted-save reconciliation can write to storage; leave that work to
    // mount rather than performing it while React creates the editor.
    if (cached && !cached.value?.pendingSave) void this.load()
  }

  getSnapshot = () => this.state
  get localRevision() {
    return this.revision
  }
  subscribe = (listener: () => void) => {
    this.listeners.add(listener)
    return () => {
      this.listeners.delete(listener)
    }
  }
  private set(next: Partial<DraftState<T>>) {
    this.state = { ...this.state, ...next }
    this.state.dirty = !sameDraftValue(this.state.value, this.state.baseline)
    for (const listener of this.listeners) listener()
  }
  private report(error: unknown) {
    clearTimeout(this.timer)
    this.set({ error, status: 'Could not save locally — keep this tab open' })
  }
  private enqueue(action: () => Promise<void>) {
    const task = this.chain.catch(() => {}).then(action)
    this.chain = task
    return task.catch((error: unknown) => {
      this.report(error)
      throw error
    })
  }
  private removeIfUnused() {
    if (!this.owners && !this.state.pending && !this.state.error) this.dispose()
  }
  mount() {
    this.owners++
    void this.load().then(() => {
      if (this.state.ready && this.summary.target.path)
        void recordOpened({
          ...this.summary,
          title: this.title(this.state.value),
          updatedAt: Date.now(),
        }).catch(() => {})
    })
    return () => {
      this.owners--
      void this.flush()
        .then(() => this.removeIfUnused())
        .catch(() => {})
    }
  }
  retain() {
    this.set({ pending: this.state.pending + 1 })
    return () => {
      this.set({ pending: this.state.pending - 1 })
      this.removeIfUnused()
    }
  }
  load() {
    if (this.loading) return this.loading
    const cached = draftReadCache.get<T>(this.key)
    const restored = cached
      ? this.restore(cached.value)
      : readDraft<T>(this.key).then((draft) => this.restore(draft))
    return (this.loading = restored.catch((error: unknown) => {
      this.set({
        ready: true,
        error,
        status: 'Local draft unavailable — keep this tab open',
      })
    }))
  }
  private async restore(draft: ContentDraft<T> | undefined) {
    if (draft) {
      this.revision = draft.revision
      this.set({ savedAt: draft.summary?.updatedAt ?? null })
      this.persisted = JSON.stringify([
        draft.schema,
        draft.baseSha,
        draft.base,
        draft.value,
        draft.pendingSave,
      ])
      if (
        draft.schema !== this.schema ||
        draftValueKind(draft.value) !== draftValueKind(this.state.baseline)
      ) {
        // Keep the original record untouched until there is a new edit.
        this.persisted = undefined
        this.set({ ready: true, previous: draft, savedAt: null, status: '' })
        return
      }
      this.attempt = draft.pendingSave
      this.set({
        previous: draft.previous,
        value: draft.value,
        baseSha: draft.baseSha,
        base: draft.base,
        status: 'Restored draft saved on this device',
      })
      // A reload lost the running request, but the fresh server value proves
      // that its submitted snapshot was committed. Rebase only that case.
      if (
        this.attempt &&
        this.confirmedSha !== this.attempt.baseSha &&
        sameDraftValue(this.state.baseline, this.attempt.value)
      ) {
        this.attempt = undefined
        this.set({
          baseSha: this.confirmedSha,
          base: { value: this.state.baseline },
        })
        await this.persist()
      }
    }
    this.set({ ready: true, status: draft ? this.state.status : '' })
  }
  setValue = (value: T | ((current: T) => T)) => {
    const next =
      typeof value === 'function'
        ? (value as (current: T) => T)(this.state.value)
        : value
    this.set({ value: next, ...(this.state.error ? {} : { status: '' }) })
    clearTimeout(this.timer)
    if (this.state.error) return
    this.timer = setTimeout(() => {
      void this.flush().catch(() => {})
    }, 350)
  }
  // After saving or discarding the active edit, keep the previous draft
  // accessible under the same entry key, including after a rename.
  private async clearActive(previous?: ContentDraft) {
    if (previous) {
      if (this.persisted || previous !== this.state.previous) {
        this.revision = await writeDraft(
          {
            ...previous,
            key: this.key,
            summary: {
              ...this.summary,
              title: previous.summary?.title ?? this.summary.title,
              updatedAt: previous.summary?.updatedAt ?? Date.now(),
            },
          },
          this.revision,
        )
      }
    } else if (this.revision || this.state.error) {
      await discardDraft(this.key, this.revision)
      this.revision = 0
    }
    this.persisted = undefined
  }
  discardPrevious = async () => {
    await this.enqueue(async () => {
      if (!this.state.previous || this.detached) return
      await this.persist({ previous: this.state.previous.previous })
    })
  }
  private async persist({ previous } = { previous: this.state.previous }) {
    if (this.detached || (!this.state.ready && this.state.error)) return
    if (!this.state.dirty && !this.attempt) {
      if (this.state.error && !this.revision) return
      await this.clearActive(previous)
      this.set({ previous, status: '', error: null, savedAt: null })
      return
    }
    const fingerprint = JSON.stringify([
      this.schema,
      this.state.baseSha,
      this.state.base,
      this.state.value,
      this.attempt,
    ])
    if (
      previous === this.state.previous &&
      fingerprint === this.persisted &&
      !this.state.error
    ) {
      this.set({ status: 'Saved on this device' })
      return
    }
    const snapshot = {
      key: this.key,
      schema: this.schema,
      baseSha: this.state.baseSha,
      base: this.state.base,
      value: this.state.value,
      summary: {
        ...this.summary,
        title: this.title(this.state.value),
        updatedAt: Date.now(),
      },
      ...(previous ? { previous } : {}),
      ...(this.attempt ? { pendingSave: this.attempt } : {}),
    }
    this.revision = await writeDraft(snapshot, this.revision)
    this.persisted = fingerprint
    this.set({
      previous,
      status: 'Saved on this device',
      error: null,
      savedAt: snapshot.summary.updatedAt,
    })
  }
  async flush() {
    clearTimeout(this.timer)
    await this.load()
    if (this.state.error && !this.state.dirty && !this.attempt) return
    await this.enqueue(() => {
      if (this.state.error) throw this.state.error
      return this.persist()
    })
  }
  async flushForSave() {
    try {
      clearTimeout(this.timer)
      await this.load()
      await this.enqueue(() => {
        if (!this.state.ready && this.state.error) throw this.state.error
        return this.persist()
      })
      if (this.state.error) throw this.state.error
    } catch (error) {
      this.requestAttention()
      throw error
    }
  }
  requestAttention() {
    this.set({ attentionRevision: this.state.attentionRevision + 1 })
  }
  handlesVisibleError(error: unknown) {
    return this.owners > 0 && error != null && this.state.error === error
  }
  async beginSave(submitted: T) {
    await this.load()
    this.attempt = { value: submitted, baseSha: this.state.baseSha }
    await this.flushForSave()
  }
  async acknowledge(submitted: T, persisted: T, sha: string) {
    clearTimeout(this.timer)
    await this.enqueue(async () => {
      this.confirmedSha = sha
      this.attempt = undefined
      this.set({
        baseline: persisted,
        base: { value: persisted },
        baseSha: sha,
        ...(sameDraftValue(this.state.value, submitted)
          ? { value: persisted }
          : {}),
      })
      await this.persist()
      if (this.summary.target.path)
        await recordOpened({
          ...this.summary,
          title: this.title(persisted),
          updatedAt: Date.now(),
        })
    }).catch(() => {})
  }
  async saved(submitted: T) {
    await this.enqueue(async () => {
      if (!sameDraftValue(this.state.value, submitted)) return
      this.attempt = undefined
      this.set({ baseline: submitted, base: { value: submitted } })
      await this.persist()
    }).catch(() => {})
  }
  async discard() {
    clearTimeout(this.timer)
    await this.enqueue(async () => {
      await this.clearActive(this.state.previous)
      this.attempt = undefined
      this.set({
        value: this.state.baseline,
        baseSha: this.confirmedSha,
        base: { value: this.state.baseline },
        error: null,
        status: '',
        savedAt: null,
        ready: true,
      })
    })
  }
  async applyMerge(value: T, latest: T, sha: string | null) {
    clearTimeout(this.timer)
    await this.enqueue(async () => {
      this.confirmedSha = sha
      this.attempt = undefined
      this.set({
        value,
        baseline: latest,
        base: { value: latest },
        baseSha: sha,
      })
      await this.persist()
    })
  }
  detach() {
    clearTimeout(this.timer)
    this.detached = true
  }
  localError(error: unknown) {
    this.report(error)
  }
  download = () =>
    downloadDraft({
      key: this.key,
      schema: this.schema,
      baseSha: this.state.baseSha,
      base: this.state.base,
      value: this.state.value,
    })
}

export function downloadDraft(draft: unknown) {
  const url = URL.createObjectURL(
    new Blob([JSON.stringify(draft, null, 2)], { type: 'application/json' }),
  )
  const link = document.createElement('a')
  link.href = url
  link.download = 'content-draft.json'
  link.click()
  setTimeout(() => URL.revokeObjectURL(url), 0)
}
