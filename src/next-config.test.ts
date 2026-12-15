import { describe, expect, it } from 'vitest'
import nextConfig from '../next.config'

async function headersFor(path: string) {
  const rules = (await nextConfig.headers?.()) ?? []
  const matching = rules.filter(({ source }) =>
    new RegExp(`^${source.replace('/:path*', '(/.*)?')}$`).test(path)
  )
  return Object.fromEntries(matching.flatMap((rule) => rule.headers.map((h) => [h.key, h.value])))
}

describe('response headers', () => {
  it('sets the security headers on every path', async () => {
    expect(await headersFor('/login')).toEqual({
      'X-Content-Type-Options': 'nosniff',
      'X-Frame-Options': 'DENY',
      'Content-Security-Policy': "frame-ancestors 'none'",
      'Referrer-Policy': 'strict-origin-when-cross-origin',
    })
  })

  it('sends no referrer from public share pages', async () => {
    expect((await headersFor('/s/token'))['Referrer-Policy']).toBe('no-referrer')
  })
})
