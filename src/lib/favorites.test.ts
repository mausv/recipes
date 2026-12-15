import { describe, expect, it } from 'vitest'
import { setupTestDb } from '@/test/db'

const { db, schema, insertUser, insertGroup, insertRecipe, shareInto } = await setupTestDb()
const { isFavorite, setFavorite } = await import('./favorites')

const ana = insertUser()
const ben = insertUser()
const outsider = insertUser()
const home = insertGroup('Home', [ana.id, ben.id])

function sharedRecipe() {
  const recipe = insertRecipe(ana.id)
  shareInto(recipe.id, home.id, ana.id)
  return recipe
}

function favoriteRows(recipeId: string) {
  return db
    .select()
    .from(schema.recipeFavorite)
    .all()
    .filter((row) => row.recipeId === recipeId)
}

describe('setFavorite', () => {
  it('favorites the user’s own recipe', () => {
    const { id } = insertRecipe(ana.id)
    expect(setFavorite(ana.id, id, true)).toEqual({})
    expect(isFavorite(ana.id, id)).toBe(true)
  })

  it('lets a member favorite a recipe shared with them', () => {
    const { id } = sharedRecipe()
    expect(setFavorite(ben.id, id, true)).toEqual({})
    expect(isFavorite(ben.id, id)).toBe(true)
  })

  it('refuses a recipe the user cannot see', () => {
    const { id } = sharedRecipe()
    expect(setFavorite(outsider.id, id, true)).toEqual({ error: 'Recipe not found' })
    expect(favoriteRows(id)).toEqual([])
  })

  it('refuses an unknown recipe', () => {
    expect(setFavorite(ana.id, 'missing', true)).toEqual({ error: 'Recipe not found' })
  })

  it('keeps a single favorite when set twice', () => {
    const { id } = insertRecipe(ana.id)
    setFavorite(ana.id, id, true)
    setFavorite(ana.id, id, true)
    expect(favoriteRows(id)).toHaveLength(1)
  })

  it('removes the favorite', () => {
    const { id } = insertRecipe(ana.id)
    setFavorite(ana.id, id, true)
    expect(setFavorite(ana.id, id, false)).toEqual({})
    expect(isFavorite(ana.id, id)).toBe(false)
  })

  it('lets a user remove a favorite after losing access to the recipe', () => {
    const { id } = sharedRecipe()
    setFavorite(ben.id, id, true)
    db.delete(schema.recipeShare).run()
    expect(setFavorite(ben.id, id, false)).toEqual({})
    expect(favoriteRows(id)).toEqual([])
  })

  it('only removes the user’s own favorite', () => {
    const { id } = sharedRecipe()
    setFavorite(ana.id, id, true)
    setFavorite(ben.id, id, true)
    setFavorite(ben.id, id, false)
    expect(isFavorite(ana.id, id)).toBe(true)
  })
})

describe('isFavorite', () => {
  it('is private to the user who set it', () => {
    const { id } = sharedRecipe()
    setFavorite(ana.id, id, true)
    expect(isFavorite(ben.id, id)).toBe(false)
  })
})
