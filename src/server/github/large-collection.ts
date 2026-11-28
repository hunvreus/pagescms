import type { RepositoryDirectoryEntry } from '#/server/repository/provider'

const maxFiles = 50
const maxBytes = 512 * 1024

export async function fillCollectionEntries(
  entries: RepositoryDirectoryEntry[],
  cachedEntries: RepositoryDirectoryEntry[],
  getFiles: (paths: string[]) => Promise<RepositoryDirectoryEntry[]>,
) {
  const cached = new Map(cachedEntries.map((entry) => [entry.path, entry]))
  const batches: RepositoryDirectoryEntry[][] = []
  let batch: RepositoryDirectoryEntry[] = []
  let bytes = 0
  for (const entry of entries) {
    if (entry.type !== 'file') continue
    const previous = cached.get(entry.path)
    if (previous?.sha === entry.sha && previous.content != null) {
      entry.content = previous.content
      continue
    }
    // Budget unknown-size files as a full batch.
    const size = entry.size ?? maxBytes
    if (batch.length && (batch.length >= maxFiles || bytes + size > maxBytes)) {
      batches.push(batch)
      batch = []
      bytes = 0
    }
    batch.push(entry)
    bytes += size
  }
  if (batch.length) batches.push(batch)

  async function fillBatch(group: RepositoryDirectoryEntry[]) {
    const files = await getFiles(group.map((entry) => entry.path))
    const byPath = new Map(files.map((file) => [file.path, file]))
    for (const entry of group) {
      const file = byPath.get(entry.path)
      if (!file || file.sha !== entry.sha)
        throw new Error('GitHub returned an incomplete collection snapshot')
      entry.content = file.content
    }
  }

  for (let offset = 0; offset < batches.length; offset += 2) {
    await Promise.all(batches.slice(offset, offset + 2).map(fillBatch))
  }
}
