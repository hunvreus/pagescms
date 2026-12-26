export function updateMediaPaths(
  paths: string[],
  previous: string,
  next?: string,
) {
  return next
    ? paths.map((path) => (path === previous ? next : path))
    : paths.filter((path) => path !== previous)
}

// Existing values may repeat when a field allows duplicates.
export function addMediaPaths(
  current: string[],
  paths: string[],
  limit: number,
) {
  if (limit === 1) return paths.length ? paths.slice(0, 1) : current
  const next = [...current]
  const seen = new Set(current)
  for (const path of paths) {
    if (next.length >= limit) break
    if (seen.has(path)) continue
    seen.add(path)
    next.push(path)
  }
  return next
}

// When the field fills midway, keep the range contiguous with the anchor.
export function mediaRange(
  paths: string[],
  start: number,
  end: number,
  selected: ReadonlySet<string>,
  capacity: number,
) {
  const range =
    start < 0
      ? [paths[end]]
      : paths.slice(Math.min(start, end), Math.max(start, end) + 1)
  if (selected.has(paths[end])) return range
  const available = range.filter((item) => !selected.has(item))
  if (available.length <= capacity) return available
  return start > end
    ? available.slice(available.length - capacity)
    : available.slice(0, capacity)
}
