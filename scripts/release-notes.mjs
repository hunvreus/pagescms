import { readFileSync } from 'node:fs'

const version = process.argv[2]
if (!/^\d+\.\d+\.\d+$/.test(version)) {
  throw new Error('Expected a stable release version such as 3.6.0')
}

const sections = readFileSync('CHANGELOG.md', 'utf8')
  .replaceAll('\r\n', '\n')
  .split(/^## /m)
  .slice(1)
const matches = sections.filter((section) =>
  section.startsWith(version + ' - '),
)

if (matches.length !== 1) {
  throw new Error(`Expected exactly one dated changelog section for ${version}`)
}
const [heading, ...lines] = matches[0].split('\n')
const [title, ...content] = lines.join('\n').trim().split('\n')
const body = content.join('\n').trim().replace(/^### /gm, '## ')
if (
  !/ - \d{4}-\d{2}-\d{2}$/.test(heading) ||
  !title ||
  title.startsWith('#') ||
  !/^## What[’']s (new|changed|fixed)\n+[-*] \S/m.test(body) ||
  !/^## How to upgrade\n+[^#\s]/m.test(body)
) {
  throw new Error(
    `Add a date, title, changes and upgrade instructions for ${version}`,
  )
}

const previous =
  sections[sections.indexOf(matches[0]) + 1]?.match(/^(\d+\.\d+\.\d+) - /)?.[1]
if (!previous)
  throw new Error('Missing previous release for the comparison link')
const repo = process.env.GITHUB_REPOSITORY || 'hunvreus/pagescms'
console.log(`${version}: ${title}`)
console.log(body)
console.log(
  `\n**Full Changelog**: https://github.com/${repo}/compare/${previous}...${version}`,
)
