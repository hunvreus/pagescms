import { expect, test } from 'vitest'
import { addMediaPaths, mediaRange } from './media-selection'

test('fills remaining slots in order without dropping previous picks or repeated values', () => {
  expect(addMediaPaths(['a', 'a'], ['a', 'b', 'b', 'c', 'd'], 4)).toEqual([
    'a',
    'a',
    'b',
    'c',
  ])
  expect(addMediaPaths(['a', 'b'], ['c'], 2)).toEqual(['a', 'b'])
  expect(addMediaPaths([], ['a', 'b'], 0)).toEqual([])
})
test('single selection replaces the previous pick', () => {
  expect(addMediaPaths(['a'], ['b'], 1)).toEqual(['b'])
})

test('ranges fill from the anchor in either direction and skip existing picks', () => {
  const paths = ['a', 'b', 'c', 'd', 'e', 'f']
  expect(mediaRange(paths, 5, 0, new Set(['f']), 2)).toEqual(['d', 'e'])
  expect(mediaRange(paths, 0, 5, new Set(['a', 'b']), 2)).toEqual(['c', 'd'])
  expect(mediaRange(paths, 5, 1, new Set(['b', 'f']), 0)).toEqual([
    'b',
    'c',
    'd',
    'e',
    'f',
  ])
})
