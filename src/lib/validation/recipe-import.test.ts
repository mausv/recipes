import { describe, expect, it } from 'vitest'
import { importUrlSchema } from './recipe-import'

describe('importUrlSchema', () => {
  it('accepts an https link', () => {
    expect(importUrlSchema.parse('https://example.com/pancakes')).toBe(
      'https://example.com/pancakes'
    )
  })

  it('accepts an http link', () => {
    expect(importUrlSchema.safeParse('http://example.com/').success).toBe(true)
  })

  it('trims the link', () => {
    expect(importUrlSchema.parse('  https://example.com/  ')).toBe('https://example.com/')
  })

  it.each(['', 'pancakes', 'example.com/pancakes', 'ftp://example.com/', 'javascript:alert(1)'])(
    'rejects %j',
    (url) => {
      const result = importUrlSchema.safeParse(url)
      expect(result.error?.issues[0].message).toBe('Enter a valid http or https link')
    }
  )

  it('rejects a value that is not a string', () => {
    expect(importUrlSchema.safeParse(42).success).toBe(false)
  })
})
