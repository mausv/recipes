import { describe, expect, it } from 'vitest'
import { RECIPE_LIMITS, type RecipeInput, recipeSchema } from './recipe'

const porridge: RecipeInput = {
  title: 'Porridge',
  description: null,
  servings: 2,
  cookedWeightGrams: null,
  tags: [],
  coverImageId: null,
  ingredients: [{ ingredientId: 'oats', quantity: 80, unit: 'g', groupName: null }],
  steps: [{ text: 'Simmer', imageId: null }],
}

function firstError(input: RecipeInput) {
  const result = recipeSchema.safeParse(input)
  return result.success ? undefined : result.error.issues[0].message
}

describe('recipeSchema', () => {
  it('accepts a complete recipe', () => {
    expect(recipeSchema.safeParse(porridge).success).toBe(true)
  })

  it('accepts a recipe without ingredients or steps', () => {
    expect(recipeSchema.safeParse({ ...porridge, ingredients: [], steps: [] }).success).toBe(true)
  })

  it('requires a non-blank title', () => {
    expect(firstError({ ...porridge, title: ' ' })).toBe('Title is required')
  })

  it('turns a blank description into null', () => {
    expect(recipeSchema.parse({ ...porridge, description: '' }).description).toBeNull()
  })

  it('rejects fractional servings', () => {
    expect(firstError({ ...porridge, servings: 1.5 })).toBe('Servings must be a whole number')
  })

  it('rejects zero servings', () => {
    expect(firstError({ ...porridge, servings: 0 })).toBe('Servings must be at least 1')
  })

  it('rejects a zero cooked weight', () => {
    expect(firstError({ ...porridge, cookedWeightGrams: 0 })).toBe('Cooked weight must be > 0')
  })

  it('normalises tags to trimmed lowercase', () => {
    expect(recipeSchema.parse({ ...porridge, tags: [' Breakfast '] }).tags).toEqual(['breakfast'])
  })

  it('drops blank and duplicate tags', () => {
    const { tags } = recipeSchema.parse({ ...porridge, tags: ['quick', '', 'Quick', 'vegan'] })
    expect(tags).toEqual(['quick', 'vegan'])
  })

  it('requires every ingredient line to have an ingredient', () => {
    const ingredients = [{ ingredientId: '', quantity: 1, unit: 'g', groupName: null }]
    expect(firstError({ ...porridge, ingredients })).toBe('Pick an ingredient for every line')
  })

  it('rejects a zero quantity', () => {
    const ingredients = [{ ingredientId: 'oats', quantity: 0, unit: 'g', groupName: null }]
    expect(firstError({ ...porridge, ingredients })).toBe('Quantity must be > 0')
  })

  it('turns a blank group name into null', () => {
    const ingredients = [{ ingredientId: 'oats', quantity: 1, unit: 'g', groupName: ' ' }]
    expect(recipeSchema.parse({ ...porridge, ingredients }).ingredients[0].groupName).toBeNull()
  })

  it('rejects an empty step', () => {
    expect(firstError({ ...porridge, steps: [{ text: '  ', imageId: null }] })).toBe(
      'Steps cannot be empty'
    )
  })

  it('accepts focus points from 0 to 100', () => {
    const steps = [{ text: 'Simmer', imageId: 'step', imageFocusX: 0, imageFocusY: 100 }]
    const parsed = recipeSchema.parse({ ...porridge, coverFocusX: 25, coverFocusY: 75, steps })
    expect(parsed).toMatchObject({ coverFocusX: 25, coverFocusY: 75, steps })
  })

  it('leaves focus points out when omitted', () => {
    const parsed = recipeSchema.parse(porridge)
    expect(parsed).not.toHaveProperty('coverFocusX')
    expect(parsed.steps[0]).not.toHaveProperty('imageFocusX')
  })

  it('rejects a cover focus outside 0 to 100', () => {
    expect(firstError({ ...porridge, coverFocusX: -1 })).toBe('Focus must be between 0 and 100')
    expect(firstError({ ...porridge, coverFocusY: 101 })).toBe('Focus must be between 0 and 100')
  })

  it('rejects a step focus outside 0 to 100', () => {
    const steps = [{ text: 'Simmer', imageId: 'step', imageFocusY: 150 }]
    expect(firstError({ ...porridge, steps })).toBe('Focus must be between 0 and 100')
  })

  it('rejects a fractional focus', () => {
    expect(firstError({ ...porridge, coverFocusX: 12.5 })).toBe('Focus must be a whole number')
  })

  describe('limits', () => {
    const step = { text: 'Stir', imageId: null }
    const line = porridge.ingredients[0]

    it('accepts every field at its limit', () => {
      const parsed = recipeSchema.safeParse({
        ...porridge,
        title: 'a'.repeat(RECIPE_LIMITS.title),
        description: 'a'.repeat(RECIPE_LIMITS.description),
        tags: Array.from({ length: RECIPE_LIMITS.tags }, (_, i) =>
          `${i}`.padStart(RECIPE_LIMITS.tag, 'a')
        ),
        ingredients: Array.from({ length: RECIPE_LIMITS.ingredients }, () => ({
          ...line,
          groupName: 'a'.repeat(RECIPE_LIMITS.groupName),
        })),
        steps: Array.from({ length: RECIPE_LIMITS.steps }, () => ({
          ...step,
          text: 'a'.repeat(RECIPE_LIMITS.step),
        })),
      })
      expect(parsed.success).toBe(true)
    })

    it('rejects a title over 200 characters', () => {
      expect(firstError({ ...porridge, title: 'a'.repeat(201) })).toBe(
        'Title must be 200 characters or less'
      )
    })

    it('measures the title after trimming', () => {
      expect(firstError({ ...porridge, title: ` ${'a'.repeat(200)} ` })).toBeUndefined()
    })

    it('rejects a description over 10,000 characters', () => {
      expect(firstError({ ...porridge, description: 'a'.repeat(10_001) })).toBe(
        'Description must be 10,000 characters or less'
      )
    })

    it('rejects a step over 5,000 characters', () => {
      expect(firstError({ ...porridge, steps: [{ ...step, text: 'a'.repeat(5_001) }] })).toBe(
        'Steps must be 5,000 characters or less'
      )
    })

    it('rejects a tag over 100 characters', () => {
      expect(firstError({ ...porridge, tags: ['a'.repeat(101)] })).toBe(
        'Tags must be 100 characters or less'
      )
    })

    it('rejects a group name over 100 characters', () => {
      const ingredients = [{ ...line, groupName: 'a'.repeat(101) }]
      expect(firstError({ ...porridge, ingredients })).toBe(
        'Group names must be 100 characters or less'
      )
    })

    it('rejects more than 300 ingredients', () => {
      const ingredients = Array.from({ length: 301 }, () => line)
      expect(firstError({ ...porridge, ingredients })).toBe(
        'A recipe can have up to 300 ingredients'
      )
    })

    it('rejects more than 200 steps', () => {
      const steps = Array.from({ length: 201 }, () => step)
      expect(firstError({ ...porridge, steps })).toBe('A recipe can have up to 200 steps')
    })

    it('rejects more than 50 tags', () => {
      const tags = Array.from({ length: 51 }, (_, i) => `tag${i}`)
      expect(firstError({ ...porridge, tags })).toBe('A recipe can have up to 50 tags')
    })
  })
})
