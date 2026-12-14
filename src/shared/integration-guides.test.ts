import { readFileSync, readdirSync } from 'node:fs'
import { resolve } from 'node:path'
import { expect, it } from 'vitest'
import { validateConfigurationSource } from '#/shared/configuration-source'

const dir = resolve('docs/public/integrations')
it.each(readdirSync(dir).filter((path) => path.endsWith('.md')))(
  'validates the complete .pages.yml example in %s',
  (path) => {
    const markdown = readFileSync(resolve(dir, path), 'utf8')
    const examples = [
      ...markdown.matchAll(/^```yaml title="\.pages\.yml"\n([\s\S]*?)^```/gm),
    ]
    expect(examples).toHaveLength(1)
    expect(validateConfigurationSource(examples[0][1]).diagnostics).toEqual([])
  },
)
