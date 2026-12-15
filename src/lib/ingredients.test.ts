import { describe, expect, it } from 'vitest'
import { setupTestDb } from '@/test/db'
import type { IngredientData } from './validation/ingredient'

const { db, schema, insertUser, insertIngredient, insertGroup, insertRecipe, shareInto } =
  await setupTestDb()
const {
  deleteIngredient,
  getIngredient,
  groupByCategory,
  listIngredientCategories,
  listIngredients,
  updateIngredient,
} = await import('./ingredients')

const user = insertUser()
const oats = insertIngredient(user.id, { name: 'Rolled oats', brand: 'Quaker', category: 'Grains' })
const butter = insertIngredient(user.id, { name: 'Butter', brand: 'Kerrygold', category: 'Dairy' })
insertIngredient(user.id, { name: 'Ghee', brand: null, category: 'Dairy' })
insertIngredient(user.id, { name: 'Peanut butter', brand: null })
db.insert(schema.ingredientUnit)
  .values([
    { ingredientId: oats.id, name: 'tbsp', grams: 8 },
    { ingredientId: oats.id, name: 'cup', grams: 90 },
  ])
  .run()

function names(q?: string) {
  return listIngredients(q).map((i) => i.name)
}

describe('listIngredients', () => {
  it('lists every ingredient sorted by name without a query', () => {
    expect(names()).toEqual(['Butter', 'Ghee', 'Peanut butter', 'Rolled oats'])
  })

  it('matches the query against the name, case-insensitively', () => {
    expect(names('BUTTER')).toEqual(['Butter', 'Peanut butter'])
  })

  it('matches the query against the brand', () => {
    expect(names('quaker')).toEqual(['Rolled oats'])
  })

  it('returns nothing when no ingredient matches', () => {
    expect(names('caviar')).toEqual([])
  })

  it('treats % in the query as a literal character', () => {
    expect(names('%')).toEqual([])
  })

  it('includes custom units sorted by name', () => {
    const [rolledOats] = listIngredients('oats')
    expect(rolledOats.units).toEqual([
      { name: 'cup', grams: 90 },
      { name: 'tbsp', grams: 8 },
    ])
  })
})

describe('getIngredient', () => {
  it('returns the ingredient with its units', () => {
    expect(getIngredient(oats.id)).toMatchObject({ name: 'Rolled oats', units: expect.any(Array) })
  })

  it('returns undefined for an unknown id', () => {
    expect(getIngredient('missing')).toBeUndefined()
  })

  it('returns an ingredient without units with an empty list', () => {
    expect(getIngredient(butter.id)?.units).toEqual([])
  })
})

describe('listIngredientCategories', () => {
  it('lists each category once, sorted, without uncategorized ingredients', () => {
    expect(listIngredientCategories()).toEqual(['Dairy', 'Grains'])
  })
})

describe('groupByCategory', () => {
  it('groups ingredients under sorted categories with uncategorized ones last', () => {
    const grouped = groupByCategory(listIngredients()).map(([category, items]) => [
      category,
      items.map((i) => i.name),
    ])
    expect(grouped).toEqual([
      ['Dairy', ['Butter', 'Ghee']],
      ['Grains', ['Rolled oats']],
      [null, ['Peanut butter']],
    ])
  })

  it('returns no groups for no ingredients', () => {
    expect(groupByCategory([])).toEqual([])
  })
})

describe('ingredient usage errors', () => {
  const ana = insertUser()
  const ben = insertUser()
  const home = insertGroup('Home', [ana.id, ben.id])

  function used(ingredientId: string, title: string, ownerId: string, unit = 'g') {
    const recipe = insertRecipe(ownerId, { title })
    db.insert(schema.recipeIngredient)
      .values({ recipeId: recipe.id, ingredientId, quantity: 1, unit, grams: 1, position: 0 })
      .run()
    return recipe
  }

  const eggValues = {
    name: 'Egg',
    brand: null,
    category: null,
    kcal: 143,
    protein: 13,
    carbs: 1,
    fat: 10,
    fiber: null,
    density: 1,
    source: 'manual',
    sourceId: null,
  } satisfies Omit<IngredientData, 'units'>

  function eggWithPieces() {
    const egg = insertIngredient(ana.id, eggValues)
    db.insert(schema.ingredientUnit)
      .values({ ingredientId: egg.id, name: 'piece', grams: 50 })
      .run()
    return egg
  }

  it('names the user’s own and shared recipes that use an ingredient being deleted', () => {
    const salt = insertIngredient(ana.id, { name: 'Salt' })
    used(salt.id, 'Bread', ana.id)
    shareInto(used(salt.id, 'Soup', ben.id).id, home.id, ben.id)
    expect(deleteIngredient(ana.id, salt.id)).toEqual({
      error: 'Used by Bread, Soup. Remove it from those recipes first.',
    })
  })

  it('counts recipes the user cannot see without naming them', () => {
    const salt = insertIngredient(ana.id, { name: 'Salt' })
    used(salt.id, 'Bread', ana.id)
    used(salt.id, 'Secret stew', insertUser().id)
    used(salt.id, 'Private pie', ben.id)
    expect(deleteIngredient(ana.id, salt.id)).toEqual({
      error: 'Used by Bread and 2 recipes you can’t see. Remove it from those recipes first.',
    })
  })

  it('reports only a count when the user can see none of the recipes', () => {
    const salt = insertIngredient(ana.id, { name: 'Salt' })
    used(salt.id, 'Secret stew', insertUser().id)
    expect(deleteIngredient(ana.id, salt.id)).toEqual({
      error: 'Used by 1 recipe you can’t see. Remove it from those recipes first.',
    })
  })

  it('names a visible recipe that uses a custom unit being removed', () => {
    const egg = eggWithPieces()
    used(egg.id, 'Secret stew', insertUser().id, 'piece')
    used(egg.id, 'Omelette', ana.id, 'piece')
    expect(updateIngredient(ana.id, egg.id, { ...eggValues, units: [] })).toEqual({
      error: 'Unit "piece" is used by Omelette',
    })
  })

  it('counts recipes the user cannot see that use a custom unit being removed', () => {
    const egg = eggWithPieces()
    used(egg.id, 'Secret stew', insertUser().id, 'piece')
    used(egg.id, 'Private pie', ben.id, 'piece')
    expect(updateIngredient(ana.id, egg.id, { ...eggValues, units: [] })).toEqual({
      error: 'Unit "piece" is used by 2 recipes you can’t see',
    })
  })
})
