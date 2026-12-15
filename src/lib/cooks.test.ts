import { eq } from 'drizzle-orm'
import { describe, expect, it } from 'vitest'
import { setupTestDb } from '@/test/db'

const { db, schema, insertUser, insertGroup, insertRecipe, shareInto } = await setupTestDb()
const { deleteCook, listCooks, logCook, summarizeCooks } = await import('./cooks')

const ana = insertUser()
const ben = db
  .insert(schema.user)
  .values({ id: crypto.randomUUID(), name: 'Ben', email: `${crypto.randomUUID()}@example.com` })
  .returning()
  .get()
const outsider = insertUser()
const home = insertGroup('Home', [ana.id, ben.id])

function sharedRecipe() {
  const recipe = insertRecipe(ana.id)
  shareInto(recipe.id, home.id, ana.id)
  return recipe
}

function entry(recipeId: string, values: { cookedOn?: string; rating?: number | null } = {}) {
  return { recipeId, cookedOn: '2026-03-01', rating: null, note: null, ...values }
}

function logged(userId: string, recipeId: string, values = {}) {
  const result = logCook(userId, entry(recipeId, values))
  if ('error' in result) throw new Error(result.error)
  return result.id
}

function findCook(id: string) {
  return db.select().from(schema.recipeCook).where(eq(schema.recipeCook.id, id)).get()
}

describe('logCook', () => {
  it('stores the entry for the user', () => {
    const { id: recipeId } = insertRecipe(ana.id)
    const id = logged(ana.id, recipeId, { rating: 4 })
    expect(findCook(id)).toMatchObject({
      recipeId,
      userId: ana.id,
      cookedOn: '2026-03-01',
      rating: 4,
      note: null,
    })
  })

  it('lets a member log a recipe shared with them', () => {
    const { id: recipeId } = sharedRecipe()
    expect(logCook(ben.id, entry(recipeId))).toHaveProperty('id')
  })

  it('refuses a user who cannot see the recipe', () => {
    const { id: recipeId } = sharedRecipe()
    expect(logCook(outsider.id, entry(recipeId))).toEqual({ error: 'Recipe not found' })
    expect(
      db.select().from(schema.recipeCook).where(eq(schema.recipeCook.recipeId, recipeId)).all()
    ).toEqual([])
  })
})

describe('listCooks', () => {
  const recipe = sharedRecipe()
  logged(ana.id, recipe.id, { cookedOn: '2026-01-01' })
  logged(ben.id, recipe.id, { cookedOn: '2026-02-01', rating: 5 })

  it('lists entries from everyone, latest cooked first, with the cook’s name', () => {
    expect(listCooks(ana.id, recipe.id).map((c) => [c.cookedOn, c.user.name])).toEqual([
      ['2026-02-01', 'Ben'],
      ['2026-01-01', 'Ana'],
    ])
  })

  it('shows the entries to a member the recipe is shared with', () => {
    expect(listCooks(ben.id, recipe.id)).toHaveLength(2)
  })

  it('hides the entries from a user who cannot see the recipe', () => {
    expect(listCooks(outsider.id, recipe.id)).toEqual([])
  })

  it('returns nothing for an unknown recipe', () => {
    expect(listCooks(ana.id, 'missing')).toEqual([])
  })
})

describe('deleteCook', () => {
  it('lets the cook delete their entry', () => {
    const { id: recipeId } = sharedRecipe()
    const id = logged(ben.id, recipeId)
    expect(deleteCook(ben.id, id)).toEqual({ recipeId })
    expect(findCook(id)).toBeUndefined()
  })

  it('refuses to delete someone else’s entry, even for the recipe owner', () => {
    const { id: recipeId } = sharedRecipe()
    const id = logged(ben.id, recipeId)
    expect(deleteCook(ana.id, id)).toEqual({ error: 'You can only delete your own entries' })
    expect(findCook(id)).toBeDefined()
  })

  it('returns an error for an unknown entry', () => {
    expect(deleteCook(ana.id, 'missing')).toEqual({ error: 'Cook entry not found' })
  })
})

describe('summarizeCooks', () => {
  it('counts the entries, finds the latest date and averages the ratings', () => {
    expect(
      summarizeCooks([
        { cookedOn: '2026-01-05', rating: 3 },
        { cookedOn: '2026-03-01', rating: null },
        { cookedOn: '2026-02-10', rating: 4 },
      ])
    ).toEqual({ count: 3, lastCookedOn: '2026-03-01', averageRating: 3.5, ratingCount: 2 })
  })

  it('has no date or average without entries', () => {
    expect(summarizeCooks([])).toEqual({
      count: 0,
      lastCookedOn: null,
      averageRating: null,
      ratingCount: 0,
    })
  })

  it('has no average when no entry is rated', () => {
    expect(summarizeCooks([{ cookedOn: '2026-01-05', rating: null }]).averageRating).toBeNull()
  })
})
