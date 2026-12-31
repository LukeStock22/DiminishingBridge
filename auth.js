import { createAuthServer, extractNeonAuthCookies, handleAuthProxyRequest } from '@neon/auth/server'

// Public name for leaderboards. Only the part of an email before the @ ever leaves the server.
export function publicName(user) {
  const name = user.name?.trim()
  if (name && !name.includes('@')) return name.slice(0, 32)
  const email = (user.email || name || '').trim()
  return email.split('@')[0].slice(0, 32) || 'Player'
}

// A chosen leaderboard name with its spaces tidied, null to go without one, or undefined if it can't be used.
export function cleanUsername(text) {
  if (typeof text !== 'string') return undefined
  const name = text.normalize('NFKC').trim().replace(/\s+/g, ' ')
  if (!name) return null
  return name.length >= 2 && name.length <= 18 && /^[\p{L}\p{N}][\p{L}\p{M}\p{N} ._'-]*$/u.test(name) &&
    !['you', 'guest'].includes(name.toLowerCase()) ? name : undefined
}

export function createIdentityService({ baseUrl, secret, origin }) {
  if (!baseUrl || !secret || secret.length < 32 || !origin) throw Error('Incomplete identity configuration.')
  const trustedOrigin = new URL(origin).origin

  function serverFor(request) {
    return createAuthServer({
      baseUrl,
      cookieSecret: secret,
      context: () => ({
        getCookies: () => extractNeonAuthCookies(request.headers.cookie || ''),
        getHeader: (name) => request.headers[name.toLowerCase()] ?? null,
        getOrigin: () => trustedOrigin,
        getFramework: () => 'node',
        // WebSocket handshakes cannot refresh cookies; the browser refreshes through the proxy.
        setCookie: () => {},
      }),
    })
  }

  return {
    async user(request) {
      if (!extractNeonAuthCookies(request.headers.cookie || '')) return null
      const { data, error } = await serverFor(request).getSession()
      if (error) throw Error('Sign-in is temporarily unavailable.')
      const user = data?.user
      return user?.id ? { id: user.id, name: user.name, email: user.emailVerified === true ? user.email : undefined } : null
    },
    async proxy(request, path) {
      return handleAuthProxyRequest({ request, path, baseUrl, cookieSecret: secret, sameSite: 'lax' })
    },
  }
}
