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
        encoding: 'utf8',
      },
    )
  } finally {
    rmSync(cwd, { recursive: true, force: true })
  }
}

const heading = '## 3.6.0 - 2026-12-21'
it('publishes only the tagged section and preserves Markdown', () => {
  const result = run(
    [
      '## Unreleased',
      'Later',
      heading,
      '',
      '### Added',
      '',
      '- **Preview**',
      '',
      '## 3.5.0 - 2026-12-19',
      'Earlier',
    ].join('\r\n'),
  )
  expect(result.status).toBe(0)
  expect(result.stdout).toBe('### Added\n\n- **Preview**\n')
})

it.each([
  '## 3.6.01 - 2026-12-21\nWrong version',
  heading + '\n\n## 3.5.0 - 2026-12-19\nOlder notes',
  heading + '\nFirst\n' + heading + '\nSecond',
  '## 3.6.0 - TBD\nNot ready',
])('rejects missing, empty, duplicate or undated notes (%#)', (changelog) => {
  expect(run(changelog).status).not.toBe(0)
})
