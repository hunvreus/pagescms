const UNIT_MULTIPLIERS = {
  b: 1,
  kb: 1024,
  kib: 1024,
  mb: 1024 * 1024,
  mib: 1024 * 1024,
  gb: 1024 * 1024 * 1024,
  gib: 1024 * 1024 * 1024,
} as const

export function parseMediaMaxSize(value: unknown): number | undefined {
  if (value === undefined || value === null) return undefined
  if (typeof value === 'number') {
    if (!Number.isSafeInteger(value) || value <= 0) {
      throw new Error(
        "'maxsize' must be a positive integer or size string such as 500KB or 2MB.",
      )
    }
    return value
  }
  if (typeof value === 'string') {
    const match = /^\s*(\d+(?:\.\d+)?)\s*(b|kib|kb|mib|mb|gib|gb)?\s*$/i.exec(
      value,
    )
    if (!match) {
      throw new Error(
        "'maxsize' must be a positive integer or size string such as 500KB or 2MB.",
      )
    }
    const amount = Number(match[1])
    const suffix = match.at(2)
    const unit = (suffix?.toLowerCase() ?? 'b') as keyof typeof UNIT_MULTIPLIERS
    const bytes = Math.round(amount * UNIT_MULTIPLIERS[unit])
    if (
      !Number.isFinite(amount) ||
      !Number.isSafeInteger(bytes) ||
      bytes <= 0
    ) {
      throw new Error(
        "'maxsize' must be a positive integer or size string such as 500KB or 2MB.",
      )
    }
    if (!suffix && !Number.isInteger(amount)) {
      throw new Error(
        "'maxsize' must be a positive integer or size string such as 500KB or 2MB.",
      )
    }
    return bytes
  }
  throw new Error(
    "'maxsize' must be a positive integer or size string such as 500KB or 2MB.",
  )
}

export function formatMediaMaxSize(bytes: number): string {
  const units = [
    ['GB', 1024 * 1024 * 1024],
    ['MB', 1024 * 1024],
    ['KB', 1024],
  ] as const
  for (const [label, divisor] of units) {
    if (bytes >= divisor) {
      const scaled = bytes / divisor
      const formatted = Number.isInteger(scaled)
        ? String(scaled)
        : scaled.toFixed(1).replace(/\.0$/, '')
      return `${formatted} ${label}`
    }
  }
  return `${bytes} ${bytes === 1 ? 'byte' : 'bytes'}`
}
