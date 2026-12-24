import { spawnSync } from 'node:child_process'
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'
import { expect, it } from 'vitest'

function run(changelog, tag = '3.6.0') {
  const cwd = mkdtempSync(join(tmpdir(), 'pagescms-notes-'))
  try {
    writeFileSync(join(cwd, 'CHANGELOG.md'), changelog)
    return spawnSync(
      process.execPath,
      [resolve('scripts/release-notes.mjs'), tag],
      {
        cwd,
        env: { ...process.env, GITHUB_REPOSITORY: 'hunvreus/pagescms' },
        encoding: 'utf8',
      },
    )
  } finally {
    rmSync(cwd, { recursive: true, force: true })
  }
}

const heading = '## 3.6.0 - 2026-12-21'
const previous = '## 3.5.0 - 2026-12-19\nEarlier'
const changes = '### What’s new\n\n- Added **previews**'
const upgrade = '### How to upgrade\n\nRedeploy.'
const entry = [heading, 'Image previews', changes, upgrade].join('\n\n')

it('formats only the tagged version with a title, upgrade steps and comparison', () => {
  const result = run(
    ['## Unreleased', 'Later', entry, previous]
      .join('\n')
      .replaceAll('\n', '\r\n'),
  )
  expect(result.status).toBe(0)
  expect(result.stdout).toBe(`3.6.0: Image previews
## What’s new

- Added **previews**

## How to upgrade

Redeploy.

**Full Changelog**: https://github.com/hunvreus/pagescms/compare/3.5.0...3.6.0
`)
})

it.each([
  entry.replace('3.6.0', '3.6.01'),
  heading,
  entry + '\n' + entry,
  entry.replace('2026-12-21', 'TBD'),
  entry.replace(changes, ''),
  entry.replace(upgrade, ''),
  entry.replace('Image previews', ''),
])(
  'rejects missing, malformed or duplicate release notes (%#)',
  (changelog) => {
    expect(run(changelog + '\n' + previous).status).not.toBe(0)
  },
)
