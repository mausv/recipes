import { describe, expect, it } from 'vitest'
import { parseIngredientLine } from './ingredient-line'

function parsed(line: string) {
  const { quantity, unit, name } = parseIngredientLine(line)
  return { quantity, unit, name }
}

describe('parseIngredientLine', () => {
  it('parses a mixed number, a unit, a name and a trailing note', () => {
    expect(parseIngredientLine('1 1/2 cups all-purpose flour, sifted')).toEqual({
      original: '1 1/2 cups all-purpose flour, sifted',
      quantity: 1.5,
      unit: 'cup',
      name: 'all-purpose flour',
    })
  })

  it('keeps the original line, trimmed', () => {
    expect(parseIngredientLine('  2 eggs  ').original).toBe('2 eggs')
  })

  describe('amounts', () => {
    it.each([
      ['2 eggs', 2],
      ['1/2 cup sugar', 0.5],
      ['1-1/2 cups flour', 1.5],
      ['2.5 kg potatoes', 2.5],
      ['2,5 kg de papas', 2.5],
      ['½ cup sugar', 0.5],
      ['1½ tsp salt', 1.5],
      ['1 ½ tsp salt', 1.5],
      ['¼ tsp nutmeg', 0.25],
      ['¾ cup milk', 0.75],
      ['⅓ cup oil', 0.333],
      ['⅔ cup water', 0.667],
      ['⅛ tsp cayenne', 0.125],
      ['1⁄3 cup oil', 0.333],
      ['200g butter', 200],
    ])('reads the amount of %j as %d', (line, quantity) => {
      expect(parsed(line).quantity).toBe(quantity)
    })

    it.each([
      ['2-3 cloves garlic', 2],
      ['2 – 3 tomatoes', 2],
      ['2 to 3 tbsp olive oil', 2],
      ['1 or 2 limes', 1],
      ['2 a 3 cucharadas de aceite de oliva', 2],
      ['2 o 3 dientes de ajo', 2],
      ['1 1/2-2 cups stock', 1.5],
    ])('takes the first number of the range %j', (line, quantity) => {
      expect(parsed(line).quantity).toBe(quantity)
    })

    it('removes the range from the name', () => {
      expect(parsed('2 to 3 tbsp olive oil')).toEqual({
        quantity: 2,
        unit: 'tbsp',
        name: 'olive oil',
      })
    })

    it('returns a null quantity for a line without an amount', () => {
      expect(parsed('salt to taste')).toEqual({ quantity: null, unit: null, name: 'salt' })
    })

    it('returns a null quantity for a zero amount', () => {
      expect(parsed('0 g sugar').quantity).toBeNull()
    })

    it('does not read a number inside the name as the amount', () => {
      expect(parsed('Freshly ground pepper, 2 turns')).toEqual({
        quantity: null,
        unit: null,
        name: 'Freshly ground pepper',
      })
    })
  })

  describe('units', () => {
    it.each([
      ['200 g flour', 'g'],
      ['200 gr harina', 'g'],
      ['200 grams flour', 'g'],
      ['3 gramos de levadura', 'g'],
      ['1 kg potatoes', 'kg'],
      ['1 kilo de papas', 'kg'],
      ['4 oz cheese', 'oz'],
      ['4 oz. cheese', 'oz'],
      ['16 ounces pasta', 'oz'],
      ['2 onzas de queso', 'oz'],
      ['1 lb ground beef', 'lb'],
      ['2 lbs ground beef', 'lb'],
      ['1 pound beef', 'lb'],
      ['1 libra de carne', 'lb'],
      ['500 ml water', 'ml'],
      ['250 mililitros de agua', 'ml'],
      ['1 L water', 'l'],
      ['1 litre water', 'l'],
      ['1 litro de leche', 'l'],
      ['1 tsp salt', 'tsp'],
      ['1 teaspoon salt', 'tsp'],
      ['1 cucharadita de sal', 'tsp'],
      ['1 cdta de sal', 'tsp'],
      ['2 Tbsp. butter', 'tbsp'],
      ['2 tablespoons butter', 'tbsp'],
      ['2 cucharadas de azúcar', 'tbsp'],
      ['1 cda de aceite', 'tbsp'],
      ['1 cucharada sopera de aceite', 'tbsp'],
      ['1 cup rice', 'cup'],
      ['1 taza de arroz', 'cup'],
      ['2 tazas de arroz', 'cup'],
      ['8 fl oz cream', 'fl oz'],
      ['8 fl. oz cream', 'fl oz'],
      ['8 fluid ounces cream', 'fl oz'],
    ])('maps %j to %s', (line, unit) => {
      expect(parsed(line).unit).toBe(unit)
    })

    it('removes the unit from the name', () => {
      expect(parsed('1 cucharada sopera de aceite').name).toBe('aceite')
    })

    it.each([
      '2 eggs',
      '3 large eggs',
      '2 lemons',
      '2 garlic cloves',
      '1 pinch salt',
      '1 clove garlic',
    ])('does not guess a unit for %j', (line) => {
      expect(parsed(line).unit).toBeNull()
    })

    it('keeps unknown unit words in the name', () => {
      expect(parsed('2 cloves garlic, minced')).toEqual({
        quantity: 2,
        unit: null,
        name: 'cloves garlic',
      })
    })

    it('does not read a unit without an amount', () => {
      expect(parsed('cup of sugar')).toEqual({ quantity: null, unit: null, name: 'cup of sugar' })
    })
  })

  describe('names', () => {
    it.each([
      ['1 cup of rice', 'rice'],
      ['1 taza de arroz', 'arroz'],
      ['200 g del queso', 'queso'],
      ['1 1/2 cups (360 ml) milk', 'milk'],
      ['2 eggs, beaten', 'eggs'],
      ['Sal al gusto', 'Sal'],
      ['Salt and pepper, to taste', 'Salt and pepper'],
      ['- 2 eggs', 'eggs'],
      ['• 1 cup milk', 'milk'],
      ['▢ 1 cup milk', 'milk'],
      ['3 large eggs', 'large eggs'],
    ])('reads the name of %j as %j', (line, name) => {
      expect(parsed(line).name).toBe(name)
    })

    it('returns an empty name for a line with only an amount and unit', () => {
      expect(parsed('2 cups').name).toBe('')
    })

    it('keeps a parenthesis that is never closed', () => {
      expect(parsed('1 cup milk (whole').name).toBe('milk (whole')
    })
  })

  describe('hostile lines', () => {
    const size = 50_000

    it.each([
      ['unclosed parentheses', '('.repeat(size)],
      ['an amount and unclosed parentheses', `1 ${'('.repeat(size)}`],
      ['a long run of digits', `${'1'.repeat(size)}x`],
      ['repeated numbers', `${'1 '.repeat(size / 2)}x`],
      ['whitespace around a dash', `1${' '.repeat(size)}-${' '.repeat(size)}x`],
      ['whitespace inside a parenthetical', `1 (${' '.repeat(size)}`],
      ['repeated bullets', `${'-'.repeat(size)} egg`],
    ])('parses %s quickly', (_label, line) => {
      const start = performance.now()
      parseIngredientLine(line)
      expect(performance.now() - start).toBeLessThan(4000)
    })
  })

  describe('leading parentheticals', () => {
    it('multiplies a can size into the amount', () => {
      expect(parsed('1 (14 oz) can diced tomatoes')).toEqual({
        quantity: 14,
        unit: 'oz',
        name: 'diced tomatoes',
      })
    })

    it('multiplies several cans', () => {
      expect(parsed('2 (400 g) latas de tomate')).toEqual({
        quantity: 800,
        unit: 'g',
        name: 'tomate',
      })
    })

    it('drops a parenthetical without a unit', () => {
      expect(parsed('2 (large) eggs')).toEqual({ quantity: 2, unit: null, name: 'eggs' })
    })

    it('reads the unit after a parenthetical without a unit', () => {
      expect(parsed('1 (heaping) cup flour')).toEqual({ quantity: 1, unit: 'cup', name: 'flour' })
    })
  })
})
