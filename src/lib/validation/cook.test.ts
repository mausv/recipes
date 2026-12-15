import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { cookSchema } from './cook'

beforeEach(() => {
  vi.useFakeTimers()
  vi.setSystemTime(new Date('2026-12-15T23:30:00.000Z'))
})

afterEach(() => {
  vi.useRealTimers()
})

function error(input: Record<string, unknown>) {
  return cookSchema.safeParse({ recipeId: 'r1', cookedOn: '2026-12-15', ...input }).error?.issues[0]
    .message
}

describe('cookSchema', () => {
  it('defaults the rating and note to null', () => {
    expect(cookSchema.parse({ recipeId: 'r1', cookedOn: '2026-12-15' })).toEqual({
      recipeId: 'r1',
      cookedOn: '2026-12-15',
      rating: null,
      note: null,
    })
  })

  it('accepts a rating from 1 to 5', () => {
    expect(cookSchema.parse({ recipeId: 'r1', cookedOn: '2026-12-15', rating: 5 }).rating).toBe(5)
  })

  it.each([0, 6, 2.5])('rejects a rating of %s', (rating) => {
    expect(error({ rating })).toBe('Rating must be a whole number from 1 to 5')
  })

  it('trims the note', () => {
    expect(
      cookSchema.parse({ recipeId: 'r1', cookedOn: '2026-12-15', note: '  Extra garlic ' }).note
    ).toBe('Extra garlic')
  })

  it('stores a blank note as no note', () => {
    expect(cookSchema.parse({ recipeId: 'r1', cookedOn: '2026-12-15', note: '   ' }).note).toBe(
      null
    )
  })

  it('rejects a note longer than 200 characters', () => {
    expect(error({ note: 'a'.repeat(201) })).toBe('Keep the note to 200 characters')
  })

  it.each(['15/12/2026', '2026-12-32', '2026-02-30', ''])('rejects the date %j', (cookedOn) => {
    expect(error({ cookedOn })).toBe('Pick a valid date')
  })

  it('accepts a past date', () => {
    expect(error({ cookedOn: '2024-02-29' })).toBeUndefined()
  })

  it('accepts tomorrow to allow for time zones ahead of the server', () => {
    expect(error({ cookedOn: '2026-12-16' })).toBeUndefined()
  })

  it('rejects a date after tomorrow', () => {
    expect(error({ cookedOn: '2026-12-17' })).toBe('The date can’t be in the future')
  })

  it('requires a recipe id', () => {
    expect(cookSchema.safeParse({ recipeId: '', cookedOn: '2026-12-15' }).success).toBe(false)
  })
})
