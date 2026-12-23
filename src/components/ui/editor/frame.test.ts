// @vitest-environment jsdom
import { expect, it } from 'vitest'
import { importEditorHtml } from './html-policy'

const source = "<iframe src='https://example.org/embed'></iframe>"

it.each([{ strip: ['span'] }, { drop: ['span'] }, { drop: ['[title]'] }])(
  'preserves frame source when selectors match only the internal marker (%j)',
  (policy) => {
    const root = document.createElement('template')
    root.innerHTML = importEditorHtml(source, policy)
    expect(root.content.querySelector('[data-editor-frame]')?.textContent).toBe(
      source,
    )
  },
)

it('ignores iframe markup in a comment when preserving original quotes', () => {
  const root = document.createElement('template')
  root.innerHTML = importEditorHtml(
    '<!-- <iframe src="https://example.org/embed"></iframe> -->' + source,
  )
  expect(root.content.querySelector('[data-editor-frame]')?.textContent).toBe(
    source,
  )
})

it('still drops explicitly restricted frames and their removed parents', () => {
  expect(importEditorHtml(source, { drop: ['iframe'] })).toBe('')
  expect(
    importEditorHtml('<span>' + source + '</span>', { drop: ['span'] }),
  ).toBe('')
})

it.each(['li', 'td', 'i', 'b', 'small', 'figcaption'])(
  'keeps frames inline inside %s',
  (tag) => {
    const parent =
      tag === 'td'
        ? '<table><tbody><tr><td>' + source + '</td></tr></tbody></table>'
        : '<' + tag + '>' + source + '</' + tag + '>'
    const root = document.createElement('template')
    root.innerHTML = importEditorHtml(parent)
    expect(
      root.content.querySelector(tag + ' > span[data-editor-frame]')
        ?.textContent,
    ).toBe(source)
  },
)

const lookalike = '<iframe src="https://example.org/embed"></iframe>'
it.each([
  `<div title='${lookalike}'></div>`,
  `<script>${lookalike}</script>`,
  `<textarea>${lookalike}</textarea>`,
  `<style>${lookalike}</style>`,
])('ignores iframe text in %s', (prefix) => {
  const root = document.createElement('template')
  root.innerHTML = importEditorHtml(prefix + source + lookalike)
  expect(
    Array.from(
      root.content.querySelectorAll('[data-editor-frame]'),
      (el) => el.textContent,
    ),
  ).toEqual([source, lookalike])
})

it('preserves a stored slash-delimited iframe without changing its spelling', () => {
  const raw = "<iframe/src='https://example.org/embed'></iframe>"
  const root = document.createElement('template')
  root.innerHTML = importEditorHtml(raw)
  expect(root.content.querySelector('[data-editor-frame]')?.textContent).toBe(
    raw,
  )
})
