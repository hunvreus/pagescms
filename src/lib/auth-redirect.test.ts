import { describe, expect, it } from 'vitest'

import {
  getSafeRedirect,
  getSignInUrl,
  getSocialCallbackUrl,
} from './auth-redirect'

describe('getSafeRedirect', () => {
  it.each([
    [undefined, '/'],
    ['', '/'],
    ['projects', '/'],
    ['/_serverFn/anything?payload=untrusted', '/'],
    ['/%5fserverFn/anything', '/'],
    ['/_serverFn%2fanything', '/'],
    ['https://example.com/steal', '/'],
    ['//example.com/steal', '/'],
    ['/.//example.com/steal', '/'],
    ['/x/..//example.com/steal', '/'],
    ['/\\example.com/steal', '/'],
    [
      '/github/owner/repo/main?tab=files#top',
      '/github/owner/repo/main?tab=files#top',
    ],
  ])('normalizes %s to %s', (input, expected) => {
    expect(getSafeRedirect(input)).toBe(expected)
  })
})

describe('getSignInUrl', () => {
  it('omits the default destination and encodes other internal paths', () => {
    expect(getSignInUrl('/')).toBe('/sign-in')
    expect(getSignInUrl('/github/owner/repo?tab=files')).toBe(
      '/sign-in?redirect=%2Fgithub%2Fowner%2Frepo%3Ftab%3Dfiles',
    )
  })
})

describe('getSocialCallbackUrl', () => {
  it.each(['%2F', '%2f'])(
    'preserves a branch with %s through sign-in',
    (slash) => {
      const href = `/github/owner/repo/docs${slash}preview?tab=files&sort=name#top`
      const callback = new URL(getSocialCallbackUrl(href), 'https://cms.test')
      expect(callback.pathname).toBe('/auth/redirect')
      expect(getSafeRedirect(callback.searchParams.get('to'))).toBe(href)
    },
  )

  it('keeps ordinary callbacks direct and rejects unsafe destinations', () => {
    const href = '/github/owner/repo/main?path=docs%2Findex'
    expect(getSocialCallbackUrl(href)).toBe(href)
    expect(getSocialCallbackUrl('//example.com/a%2Fb')).toBe('/')
    expect(getSocialCallbackUrl('/_serverFn%2Fanything')).toBe('/')
  })
})
