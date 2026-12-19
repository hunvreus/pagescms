// @vitest-environment jsdom
import { renderToStaticMarkup } from 'react-dom/server'
import { expect, it } from 'vitest'
import { TestI18n } from '#/i18n/test-provider'
import { FileEditorMenu } from './file-editor-menu'

it('keeps a busy menu focusable unless the editor explicitly disables it', () => {
  for (const disabled of [false, true]) {
    document.body.innerHTML = renderToStaticMarkup(
      <TestI18n>
        <FileEditorMenu busy disabled={disabled} href="https://github.com/" />
      </TestI18n>,
    )
    const button = document.querySelector('button')!
    expect(button.getAttribute('aria-busy')).toBe('true')
    button.focus()
    expect(document.activeElement === button).toBe(!disabled)
  }
  document.body.replaceChildren()
})
