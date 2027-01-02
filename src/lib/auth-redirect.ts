const FALLBACK_REDIRECT = '/'

export function getSafeRedirect(value: unknown): string {
  if (typeof value !== 'string' || !value.startsWith('/')) {
    return FALLBACK_REDIRECT
  }
  if (value.startsWith('//') || value.includes('\\')) {
    return FALLBACK_REDIRECT
  }

  try {
    const url = new URL(value, 'https://app.pagescms.org')
    if (url.origin !== 'https://app.pagescms.org') return FALLBACK_REDIRECT
    if (url.pathname.startsWith('//')) return FALLBACK_REDIRECT
    const path = decodeURIComponent(url.pathname)
    if (path === '/_serverFn' || path.startsWith('/_serverFn/'))
      return FALLBACK_REDIRECT
    return `${url.pathname}${url.search}${url.hash}`
  } catch {
    return FALLBACK_REDIRECT
  }
}

export function getSignInUrl(redirectTo: string): string {
  const safeRedirect = getSafeRedirect(redirectTo)
  return safeRedirect === FALLBACK_REDIRECT
    ? '/sign-in'
    : `/sign-in?redirect=${encodeURIComponent(safeRedirect)}`
}

export function getSocialCallbackUrl(destination: string): string {
  const href = getSafeRedirect(destination)
  // Better Auth rejects encoded slashes in callback paths. Keep the branch
  // intact in the query until /auth/redirect validates the destination again.
  return /^[^?#]*%2f/i.test(href)
    ? `/auth/redirect?to=${encodeURIComponent(href)}`
    : href
}
