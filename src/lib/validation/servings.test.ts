import { describe, expect, it } from 'vitest'
import { servingsParamsSchema } from './servings'

describe('servingsParamsSchema', () => {
  it('reads servings and mode from query strings', () => {
    expect(servingsParamsSchema.parse({ servings: '2.5', mode: 'split' })).toEqual({
      servings: 2.5,
      mode: 'split',
    })
  })

  it('defaults to the recipe servings in scale mode', () => {
    expect(servingsParamsSchema.parse({})).toEqual({ mode: 'scale' })
  })

  it.each([
    ['zero servings', { servings: '0' }],
    ['negative servings', { servings: '-2' }],
    ['too many servings', { servings: '1000' }],
    ['non-numeric servings', { servings: 'lots' }],
    ['repeated servings', { servings: ['2', '3'] }],
    ['an unknown mode', { mode: 'double' }],
  ])('rejects %s', (_, params) => {
    expect(servingsParamsSchema.safeParse(params).success).toBe(false)
  })
})
