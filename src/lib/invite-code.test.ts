import { timingSafeEqual } from 'node:crypto'
import { APIError } from 'better-auth/api'
import { describe, expect, it, vi } from 'vitest'
import { assertValidInviteCode } from './invite-code'

vi.mock('node:crypto', async (importOriginal) => {
  const actual = await importOriginal<typeof import('node:crypto')>()
  return { ...actual, timingSafeEqual: vi.fn(actual.timingSafeEqual) }
})

function rejection(provided: unknown, expected: string | undefined) {
  try {
    assertValidInviteCode(provided, expected)
  } catch (error) {
    return error
  }
}

describe('assertValidInviteCode', () => {
  it('accepts the configured code', () => {
    expect(() => assertValidInviteCode('open-sesame', 'open-sesame')).not.toThrow()
  })

  it('rejects a different code', () => {
    expect(rejection('wrong', 'open-sesame')).toBeInstanceOf(APIError)
  })

  it('rejects with a 403 status', () => {
    expect(rejection('wrong', 'open-sesame')).toMatchObject({ statusCode: 403 })
  })

  it('rejects a code that only shares a prefix with the configured one', () => {
    expect(rejection('open', 'open-sesame')).toBeInstanceOf(APIError)
  })

  it('compares the codes in constant time', () => {
    vi.mocked(timingSafeEqual).mockClear()
    assertValidInviteCode('open-sesame', 'open-sesame')
    expect(timingSafeEqual).toHaveBeenCalledOnce()
  })

  it('rejects a missing code', () => {
    expect(rejection(undefined, 'open-sesame')).toBeInstanceOf(APIError)
  })

  it('rejects a non-string code', () => {
    expect(rejection(1234, '1234')).toBeInstanceOf(APIError)
  })

  it('compares codes case-sensitively', () => {
    expect(rejection('OPEN-SESAME', 'open-sesame')).toBeInstanceOf(APIError)
  })

  it('rejects every sign-up when no code is configured', () => {
    expect(rejection(undefined, undefined)).toBeInstanceOf(APIError)
  })

  it('rejects an empty code even when the configured code is empty', () => {
    expect(rejection('', '')).toBeInstanceOf(APIError)
  })
})
