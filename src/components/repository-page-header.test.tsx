import { TestI18n } from '#/i18n/test-provider'
import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it } from 'vitest'

import { RepositoryPageHeader } from './repository-page-header'
import { RepositoryContentTopContext } from './repository-content-top'
import { RepositoryAdminPage } from '#/features/admin/repository-admin-page'
import { EditorLayout } from './editor-layout'

describe('RepositoryPageHeader', () => {
  it.each([
    <RepositoryAdminPage title="Test">
      <article>Content</article>
    </RepositoryAdminPage>,
    <RepositoryAdminPage title="Test" contentWidth="narrow">
      <article>Content</article>
    </RepositoryAdminPage>,
    <EditorLayout header={<RepositoryPageHeader>Test</RepositoryPageHeader>}>
      <article>Content</article>
    </EditorLayout>,
  ])(
    'renders the slot and page body as direct siblings in the same container',
    (layout) => {
      const html = renderToStaticMarkup(
        <TestI18n>
          <RepositoryContentTopContext value={<aside>Notice</aside>}>
            {layout}
          </RepositoryContentTopContext>
        </TestI18n>,
      )
      expect(html).toContain(
        '<aside>Notice</aside><article>Content</article></div>',
      )
      expect(html.match(/<aside>/g)).toHaveLength(1)
      expect(html.indexOf('</header>')).toBeLessThan(html.indexOf('<aside>'))
    },
  )

  it('keeps the server and initial client live region stable', () => {
    const html = renderToStaticMarkup(
      <TestI18n>
        {<RepositoryPageHeader refreshing>Title</RepositoryPageHeader>}
      </TestI18n>,
    )

    expect(html).not.toContain('Refreshing page')
  })
})
