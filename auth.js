import { createAuthServer, extractNeonAuthCookies, handleAuthProxyRequest } from '@neon/auth/server'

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
