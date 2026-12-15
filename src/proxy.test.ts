import { NextRequest } from 'next/server'
import {
  getRewrittenUrl,
  isRewrite,
  unstable_doesMiddlewareMatch,
} from 'next/experimental/testing/server'
import { describe, expect, it } from 'vitest'
import { setupTestDb } from '@/test/db'

const { insertUser, insertRecipe } = await setupTestDb()
const { createPublicLink, revokePublicLink } = await import('@/lib/public-links')
const { config, proxy } = await import('./proxy')

const owner = insertUser()

function linkedRecipe() {
  const recipe = insertRecipe(owner.id)
  const link = createPublicLink(recipe.id, owner.id)
  if (link.error !== undefined) throw new Error(link.error)
  return { recipe, token: link.token }
}

function request(path: string, cookie?: string) {
  return new NextRequest(`http://localhost${path}`, {
    headers: cookie ? { cookie } : {},
  })
}

const signedIn = 'better-auth.session_token=abc'

describe('proxy', () => {
  it('runs on public link pages', () => {
    expect(unstable_doesMiddlewareMatch({ config, url: '/s/abc' })).toBe(true)
  })

  it('does not run on the not-found page it rewrites to', () => {
    expect(unstable_doesMiddlewareMatch({ config, url: '/_not-found' })).toBe(false)
  })

  it('redirects signed-out visitors of app pages to login', () => {
    const res = proxy(request('/recipes/1?x=1'))
    expect(res.headers.get('location')).toBe('http://localhost/login?next=%2Frecipes%2F1%3Fx%3D1')
  })

  it('lets signed-in users through to app pages', () => {
    const res = proxy(request('/recipes/1', signedIn))
    expect(res.headers.get('x-middleware-next')).toBe('1')
  })

  it('lets signed-out visitors open a valid public link', () => {
    const { token } = linkedRecipe()
    const res = proxy(request(`/s/${token}`))
    expect(res.headers.get('x-middleware-next')).toBe('1')
    expect(res.headers.get('location')).toBeNull()
  })

  it('sends no referrer from public link pages', () => {
    const { token } = linkedRecipe()
    expect(proxy(request(`/s/${token}`)).headers.get('referrer-policy')).toBe('no-referrer')
  })

  it('lets signed-out visitors load images behind a valid public link', () => {
    const { token } = linkedRecipe()
    const res = proxy(request(`/s/${token}/images/some-image`))
    expect(res.headers.get('x-middleware-next')).toBe('1')
  })

  it('rewrites an unknown token to the not-found page', () => {
    const res = proxy(request('/s/unknown'))
    expect(isRewrite(res)).toBe(true)
    expect(getRewrittenUrl(res)).toBe('http://localhost/_not-found')
  })

  it('rewrites a revoked token to the not-found page', () => {
    const { recipe, token } = linkedRecipe()
    revokePublicLink(recipe.id, owner.id)
    expect(getRewrittenUrl(proxy(request(`/s/${token}`)))).toBe('http://localhost/_not-found')
  })

  it('rewrites images behind an unknown token to the not-found page', () => {
    expect(isRewrite(proxy(request('/s/unknown/images/some-image')))).toBe(true)
  })

  it('checks the token even for signed-in users', () => {
    expect(isRewrite(proxy(request('/s/unknown', signedIn)))).toBe(true)
  })
})
