import { TestI18n } from '#/i18n/test-provider'
import { renderToStaticMarkup } from 'react-dom/server'
import { expect, it } from 'vitest'
import {
  ConfigurationImportButton,
  ConfigurationSetup,
} from './configuration-setup'

it('offers import, manual setup and documentation without a plugin', () => {
  const html = renderToStaticMarkup(
    <TestI18n>
      <ConfigurationSetup disabled={false} onImport={() => {}} />
    </TestI18n>,
  )
  expect(html).toContain('Configure your project')
  expect(html).toContain('https://pagescms.org/docs/configuration/')
  expect(html).toContain('Read the docs')
  expect(html).toContain('Decap CMS')
  expect(html).toContain('Sveltia CMS')
  expect(html).toContain('.pages.yml')
  expect(html).toContain('>Import<')
  expect(html).toMatch(/<button[^>]*data-size="sm"/)
  expect(html).toMatch(/<a [^>]*data-size="sm"/)
  expect(html).toContain('data-variant="default"')
  expect(html).not.toContain('Auto-generate')
})

it('keeps the header import action at the standard size', () => {
  const html = renderToStaticMarkup(
    <TestI18n>
      <ConfigurationImportButton
        inHeader
        disabled={false}
        onImport={() => {}}
      />
    </TestI18n>,
  )
  expect(html).toContain('data-size="default"')
})

it('keeps import and docs when a plugin contributes an action and hint', () => {
  const html = renderToStaticMarkup(
    <TestI18n>
      <ConfigurationSetup
        disabled
        onImport={() => {}}
        action={<button>Generate</button>}
        description="Choose an option"
        note="One left"
      />
    </TestI18n>,
  )
  expect(html).toContain('Choose an option')
  expect(html).toContain('One left')
  expect(html).toContain('>Generate<')
  expect(html).toContain('data-variant="default"')
  expect(html).toMatch(/<button[^>]*disabled[^>]*>.*>Import</)
  expect(html).toContain('Read the docs')
})
