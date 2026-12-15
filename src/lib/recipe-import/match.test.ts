import { describe, expect, it } from 'vitest'
import { ingredientMatcher } from './match'

const library = [
  'All-purpose flour',
  'Brown sugar',
  'Butter',
  'Egg',
  'Harina de trigo',
  'Limón',
  'Olive oil',
  'Salt',
  'Sugar',
  'Tomato',
  'Whole wheat flour',
].map((name, i) => ({ id: `id-${i}`, name }))

const matchIngredient = ingredientMatcher(library)

function matched(name: string) {
  return matchIngredient(name)?.name ?? null
}

describe('ingredientMatcher', () => {
  it('matches the same name regardless of case', () => {
    expect(matched('ALL-PURPOSE FLOUR')).toBe('All-purpose flour')
  })

  it('returns the library item itself', () => {
    expect(matchIngredient('butter')).toBe(library[2])
  })

  it('ignores accents', () => {
    expect(matched('limon')).toBe('Limón')
  })

  it.each([
    ['eggs', 'Egg'],
    ['tomatoes', 'Tomato'],
    ['limones', 'Limón'],
  ])('matches the simple plural %j to %s', (name, expected) => {
    expect(matched(name)).toBe(expected)
  })

  it('matches a library name contained in the line', () => {
    expect(matched('large eggs')).toBe('Egg')
  })

  it('prefers the most specific library name contained in the line', () => {
    expect(matched('light brown sugar')).toBe('Brown sugar')
  })

  it('prefers an exact match over a longer name', () => {
    expect(matched('sugar')).toBe('Sugar')
  })

  it('matches a line contained in a library name', () => {
    expect(matched('harina')).toBe('Harina de trigo')
  })

  it('prefers a library name contained in the line over one containing the line', () => {
    expect(matched('extra virgin olive oil')).toBe('Olive oil')
  })

  it('compares whole words, not substrings', () => {
    expect(matched('unsalted butter')).toBe('Butter')
    expect(matched('eggplant')).toBeNull()
  })

  it('returns null when nothing matches', () => {
    expect(matched('saffron')).toBeNull()
  })

  it('returns null for an empty name', () => {
    expect(matched('')).toBeNull()
  })

  it('returns null for an empty library', () => {
    expect(ingredientMatcher([])('sugar')).toBeNull()
  })

  it('reads each library name once however many lines it matches', () => {
    let reads = 0
    const counted = library.map((item) => ({
      get name() {
        reads++
        return item.name
      },
    }))
    const match = ingredientMatcher(counted)
    match('eggs')
    match('sugar')
    match('saffron')
    expect(reads).toBe(library.length)
  })
})
