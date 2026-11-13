import { describe, expect, it } from 'vitest'
import { parseAmount, roundServings, scaleToAmount, stepServings } from './scaling'

describe('scaleToAmount', () => {
  it('scales up when the amount exceeds the line quantity', () => {
    expect(scaleToAmount(4, 500, 1000)).toEqual({ factor: 2, servings: 8 })
  })

  it('scales down when the amount is below the line quantity', () => {
    expect(scaleToAmount(4, 200, 50)).toEqual({ factor: 0.25, servings: 1 })
  })

  it('keeps the recipe as written when the amount matches the line', () => {
    expect(scaleToAmount(3, 1.5, 1.5)).toEqual({ factor: 1, servings: 3 })
  })

  it('returns fractional servings', () => {
    expect(scaleToAmount(2, 750, 1000).servings).toBeCloseTo(2.6667)
  })

  it('reproduces the typed amount when the factor is applied to the line', () => {
    const { factor } = scaleToAmount(2, 300, 1000)
    expect(300 * factor).toBeCloseTo(1000)
  })
})

describe('roundServings', () => {
  it('keeps whole servings', () => {
    expect(roundServings(3)).toBe(3)
  })

  it('rounds to one decimal', () => {
    expect(roundServings(2.6667)).toBe(2.7)
  })

  it('drops floating point noise', () => {
    expect(roundServings(1.0000000000000002)).toBe(1)
  })
})

describe('stepServings', () => {
  it('steps a fraction up to the next whole number', () => {
    expect(stepServings(2.7, 1)).toBe(3)
  })

  it('steps a fraction down to the previous whole number', () => {
    expect(stepServings(2.7, -1)).toBe(2)
  })

  it('steps whole servings by one', () => {
    expect(stepServings(3, 1)).toBe(4)
    expect(stepServings(3, -1)).toBe(2)
  })

  it('steps from the displayed value', () => {
    expect(stepServings(2.96, 1)).toBe(4)
    expect(stepServings(2.96, -1)).toBe(2)
  })

  it('steps a small fraction up to one', () => {
    expect(stepServings(0.4, 1)).toBe(1)
  })
})

describe('parseAmount', () => {
  it.each([
    ['1000', 1000],
    ['2.5', 2.5],
    [' 3 ', 3],
    ['0.01', 0.01],
  ])('parses %j', (text, amount) => {
    expect(parseAmount(text)).toBe(amount)
  })

  it.each(['', '   ', '0', '-1', 'abc', 'Infinity', '1e999'])('rejects %j', (text) => {
    expect(parseAmount(text)).toBeNull()
  })
})
