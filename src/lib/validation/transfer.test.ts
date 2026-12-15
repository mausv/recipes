import { describe, expect, it } from 'vitest'
import { type ExportDoc, exportSchema, importModeSchema } from './transfer'

const recipe: ExportDoc['recipes'][number] = {
  id: 'r1',
  title: 'Porridge',
  description: null,
  servings: 2,
  cookedWeightGrams: null,
  tags: [],
  coverImageId: null,
  coverFocusX: 30,
  coverFocusY: 70,
  ingredients: [
    { ingredientId: 'i1', quantity: 80, unit: 'g', grams: 80, groupName: null, position: 0 },
  ],
  steps: [{ text: 'Simmer', imageId: null, imageFocusX: 50, imageFocusY: 50, position: 0 }],
  comments: [{ authorName: 'Ana', text: 'Nice', createdAt: '2026-01-02T03:04:05.678Z' }],
  notes: [{ authorName: 'Ana', text: 'Less salt', updatedAt: '2026-01-02T03:04:05.678Z' }],
  favorite: true,
  cooks: [
    {
      cookedOn: '2026-01-02',
      rating: 4,
      note: 'Extra milk',
      createdAt: '2026-01-02T20:00:00.000Z',
    },
  ],
}

const doc: ExportDoc = {
  version: 1,
  exportedAt: '2026-10-12T08:00:00.000Z',
  ingredients: [
    {
      id: 'i1',
      name: 'Oats',
      brand: null,
      category: 'Grains',
      kcal: 380,
      protein: 13,
      carbs: 60,
      fat: 7,
      fiber: null,
      density: 1,
      source: 'manual',
      sourceId: null,
      units: [{ name: 'cup', grams: 90 }],
    },
  ],
  recipes: [recipe],
}

const imageId = '0b7c1a9e-3f7d-4c55-9a1e-2d8f6b4c3a21'

function firstError(input: unknown) {
  return exportSchema.safeParse(input).error?.issues[0].message
}

describe('exportSchema', () => {
  it('accepts a document without images', () => {
    expect(exportSchema.safeParse(doc).success).toBe(true)
  })

  it('accepts a document with base64 images', () => {
    const images = [{ id: imageId, width: 10, height: 10, data: 'UklGRg==' }]
    expect(exportSchema.safeParse({ ...doc, images }).success).toBe(true)
  })

  it('defaults a missing ingredient category to null for older exports', () => {
    const legacy = { ...doc.ingredients[0], category: undefined }
    const parsed = exportSchema.parse({ ...doc, ingredients: [legacy] })
    expect(parsed.ingredients[0].category).toBeNull()
  })

  it('defaults missing focus points to the centre for older exports', () => {
    const legacy = {
      ...recipe,
      coverFocusX: undefined,
      coverFocusY: undefined,
      steps: [{ text: 'Simmer', imageId: null, position: 0 }],
    }
    const parsed = exportSchema.parse({ ...doc, recipes: [legacy] })
    expect(parsed.recipes[0]).toMatchObject({
      coverFocusX: 50,
      coverFocusY: 50,
      steps: [{ imageFocusX: 50, imageFocusY: 50 }],
    })
  })

  it('accepts a recipe without favorite and cooks from an older export', () => {
    const legacy = { ...recipe, favorite: undefined, cooks: undefined }
    const parsed = exportSchema.parse({ ...doc, recipes: [legacy] })
    expect(parsed.recipes[0].favorite).toBeUndefined()
    expect(parsed.recipes[0].cooks).toEqual([])
  })

  it('keeps the favorite flag and cook entries', () => {
    expect(exportSchema.parse(doc).recipes[0]).toMatchObject({
      favorite: true,
      cooks: [{ cookedOn: '2026-01-02', rating: 4, note: 'Extra milk' }],
    })
  })

  it.each([0, 6, 3.5])('rejects a cook rating of %s', (rating) => {
    const recipes = [{ ...recipe, cooks: [{ ...recipe.cooks[0], rating }] }]
    expect(exportSchema.safeParse({ ...doc, recipes }).success).toBe(false)
  })

  it('rejects a cook with an invalid date', () => {
    const recipes = [{ ...recipe, cooks: [{ ...recipe.cooks[0], cookedOn: '2026-02-30' }] }]
    expect(firstError({ ...doc, recipes })).toBe('Pick a valid date')
  })

  it('rejects a cook dated in the future', () => {
    const recipes = [{ ...recipe, cooks: [{ ...recipe.cooks[0], cookedOn: '9999-12-31' }] }]
    expect(firstError({ ...doc, recipes })).toBe('The date can’t be in the future')
  })

  it('rejects a cook note over 200 characters', () => {
    const recipes = [{ ...recipe, cooks: [{ ...recipe.cooks[0], note: 'a'.repeat(201) }] }]
    expect(firstError({ ...doc, recipes })).toBe('Keep the note to 200 characters')
  })

  it('stores a blank cook note as no note', () => {
    const recipes = [{ ...recipe, cooks: [{ ...recipe.cooks[0], note: ' ' }] }]
    expect(exportSchema.parse({ ...doc, recipes }).recipes[0].cooks[0].note).toBeNull()
  })

  it('rejects a recipe title over the recipe limit', () => {
    const recipes = [{ ...recipe, title: 'a'.repeat(201) }]
    expect(firstError({ ...doc, recipes })).toBe('Title must be 200 characters or less')
  })

  it('rejects a step over the recipe limit', () => {
    const recipes = [{ ...recipe, steps: [{ ...recipe.steps[0], text: 'a'.repeat(5_001) }] }]
    expect(firstError({ ...doc, recipes })).toBe('Steps must be 5,000 characters or less')
  })

  it('rejects a focus point outside 0 to 100', () => {
    const recipes = [{ ...recipe, coverFocusY: 120 }]
    expect(firstError({ ...doc, recipes })).toBe('Focus must be between 0 and 100')
  })

  it('rejects another version with a clear message', () => {
    expect(firstError({ ...doc, version: 2 })).toBe(
      'Unsupported export version, expected version 1'
    )
  })

  it('rejects a document without a version', () => {
    expect(firstError({ ...doc, version: undefined })).toBe(
      'Unsupported export version, expected version 1'
    )
  })

  it('rejects an invalid export date', () => {
    expect(exportSchema.safeParse({ ...doc, exportedAt: 'yesterday' }).success).toBe(false)
  })

  it('normalises recipe tags', () => {
    const parsed = exportSchema.parse({
      ...doc,
      recipes: [{ ...recipe, tags: [' Quick', 'quick'] }],
    })
    expect(parsed.recipes[0].tags).toEqual(['quick'])
  })

  it('rejects an image id that is not a UUID', () => {
    const images = [{ id: '../recipes.db', width: 10, height: 10, data: 'UklGRg==' }]
    expect(firstError({ ...doc, images })).toBe('Invalid image id')
  })

  it('rejects a cover image id that is not a UUID', () => {
    const recipes = [{ ...recipe, coverImageId: '../../etc/passwd' }]
    expect(firstError({ ...doc, recipes })).toBe('Invalid image id')
  })

  it('rejects image data that is not base64', () => {
    const images = [{ id: imageId, width: 10, height: 10, data: 'not base64!' }]
    expect(exportSchema.safeParse({ ...doc, images }).success).toBe(false)
  })

  it('rejects an unknown ingredient source', () => {
    const ingredients = [{ ...doc.ingredients[0], source: 'web' }]
    expect(exportSchema.safeParse({ ...doc, ingredients }).success).toBe(false)
  })

  it('rejects a comment with an invalid date', () => {
    const comments = [{ authorName: 'Ana', text: 'Nice', createdAt: 'today' }]
    const recipes = [{ ...recipe, comments }]
    expect(exportSchema.safeParse({ ...doc, recipes }).success).toBe(false)
  })
})

describe('importModeSchema', () => {
  it.each(['merge', 'replace'])('accepts %s', (mode) => {
    expect(importModeSchema.parse(mode)).toBe(mode)
  })

  it('rejects any other mode', () => {
    expect(importModeSchema.safeParse('append').error?.issues[0].message).toBe(
      'Choose merge or replace'
    )
  })
})
