import { readFileSync } from 'node:fs'

const version = process.argv[2]
if (!/^\d+\.\d+\.\d+$/.test(version)) {
  throw new Error('Expected a stable release version such as 3.6.0')
}

const sections = readFileSync('CHANGELOG.md', 'utf8')
  .replaceAll('\r\n', '\n')
  .split(/^## /m)
  .slice(1)
  .filter((section) => section.startsWith(version + ' - '))

if (sections.length !== 1) {
  throw new Error(`Expected exactly one dated changelog section for ${version}`)
}
const [heading, ...lines] = sections[0].split('\n')
const notes = lines.join('\n').trim()
if (!/ - \d{4}-\d{2}-\d{2}$/.test(heading) || !notes) {
  throw new Error(`Add a date and release notes for ${version} to CHANGELOG.md`)
}
console.log(notes)
