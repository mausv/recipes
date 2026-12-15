import { getSessionCookie } from 'better-auth/cookies'
import { type NextRequest, NextResponse } from 'next/server'
import { publicLinkExists } from '@/lib/public-links'

export function proxy(request: NextRequest) {
  const { pathname, search } = request.nextUrl
  const token = pathname.match(/^\/s\/([^/]+)/)?.[1]
  if (token !== undefined) {
    if (!publicLinkExists(token)) return NextResponse.rewrite(new URL('/_not-found', request.url))
    return NextResponse.next({ headers: { 'Referrer-Policy': 'no-referrer' } })
  }
  if (getSessionCookie(request)) return NextResponse.next()
  const login = new URL('/login', request.url)
  if (pathname !== '/') login.searchParams.set('next', pathname + search)
  return NextResponse.redirect(login)
}

export const config = {
  matcher: [
    '/((?!api|login|signup|forgot-password|reset-password|\\.well-known|_next|_not-found|icon.svg|apple-icon.png|manifest.webmanifest).*)',
  ],
}
