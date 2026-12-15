import { eq } from 'drizzle-orm'
import { describe, expect, it } from 'vitest'
import { pngBuffer, setupTestDb } from '@/test/db'

const { db, schema, insertUser, insertIngredient, insertGroup, insertRecipe, shareInto } =
  await setupTestDb()
const { saveImage } = await import('./images')
const { copyRecipe } = await import('./recipes')
const { buildExport } = await import('./transfer')
const {
  createPublicLink,
  getPublicRecipe,
  getPublicToken,
  isPublicImage,
  publicImageUrl,
  publicLinkExists,
  publicUrl,
  revokePublicLink,
} = await import('./public-links')

const owner = insertUser()
const member = insertUser()
const kitchen = insertGroup('Kitchen', [owner.id, member.id])
const oats = insertIngredient(owner.id, { name: 'Oats', brand: 'Acme', kcal: 380, fiber: 10 })
const milk = insertIngredient(owner.id, {
  name: 'Milk',
  kcal: 60,
  protein: 3.4,
  carbs: 4.8,
  fat: 3,
})

function sharedRecipe(values: Partial<typeof schema.recipe.$inferInsert> = {}) {
  const recipe = insertRecipe(owner.id, values)
  shareInto(recipe.id, kitchen.id, owner.id)
  return recipe
}

function linked(values: Partial<typeof schema.recipe.$inferInsert> = {}) {
  const recipe = sharedRecipe(values)
  const result = createPublicLink(recipe.id, owner.id)
  if (result.error !== undefined) throw new Error(result.error)
  return { recipe, token: result.token }
}

function linkRows(recipeId: string) {
  return db
    .select()
    .from(schema.recipePublicLink)
    .where(eq(schema.recipePublicLink.recipeId, recipeId))
    .all()
}

function found(token: string) {
  const recipe = getPublicRecipe(token)
  if (!recipe) throw new Error('Public recipe not found')
  return recipe
}

describe('publicUrl', () => {
  it('builds the share page URL under BETTER_AUTH_URL', () => {
    expect(publicUrl('abc')).toBe('http://localhost:3000/s/abc')
  })
})

describe('publicImageUrl', () => {
  it('scopes the image path to the token', () => {
    expect(publicImageUrl('abc', 'img1')).toBe('/s/abc/images/img1')
  })
})

describe('createPublicLink', () => {
  it('returns a random base64url token of at least 24 bytes', () => {
    const { token } = linked()
    expect(token).toMatch(/^[\w-]{32,}$/)
  })

  it('stores the link with its creator', () => {
    const { recipe, token } = linked()
    expect(linkRows(recipe.id)).toMatchObject([{ token, createdById: owner.id }])
  })

  it('returns the existing link when called again', () => {
    const { recipe, token } = linked()
    expect(createPublicLink(recipe.id, owner.id)).toEqual({ token })
    expect(linkRows(recipe.id)).toHaveLength(1)
  })

  it('gives different recipes different tokens', () => {
    expect(linked().token).not.toBe(linked().token)
  })

  it('refuses a group member who can see but does not own the recipe', () => {
    const recipe = sharedRecipe()
    expect(createPublicLink(recipe.id, member.id)).toEqual({
      error: 'Only the owner can delete or share this recipe',
    })
    expect(linkRows(recipe.id)).toEqual([])
  })

  it('reports a recipe the user cannot see as not found', () => {
    expect(createPublicLink(insertRecipe(owner.id).id, insertUser().id)).toEqual({
      error: 'Recipe not found',
    })
  })

  it('reports an unknown recipe as not found', () => {
    expect(createPublicLink('missing', owner.id)).toEqual({ error: 'Recipe not found' })
  })
})

describe('getPublicToken', () => {
  it('returns the owner’s token', () => {
    const { recipe, token } = linked()
    expect(getPublicToken(recipe.id, owner.id)).toBe(token)
  })

  it('returns null when the recipe has no link', () => {
    expect(getPublicToken(sharedRecipe().id, owner.id)).toBeNull()
  })

  it('hides the token from a group member who is not the owner', () => {
    const { recipe } = linked()
    expect(getPublicToken(recipe.id, member.id)).toBeNull()
  })
})

describe('revokePublicLink', () => {
  it('deletes the link', () => {
    const { recipe } = linked()
    expect(revokePublicLink(recipe.id, owner.id)).toEqual({})
    expect(linkRows(recipe.id)).toEqual([])
  })

  it('succeeds when there is no link', () => {
    expect(revokePublicLink(sharedRecipe().id, owner.id)).toEqual({})
  })

  it('refuses a group member who does not own the recipe and keeps the link', () => {
    const { recipe } = linked()
    expect(revokePublicLink(recipe.id, member.id)).toEqual({
      error: 'Only the owner can delete or share this recipe',
    })
    expect(linkRows(recipe.id)).toHaveLength(1)
  })

  it('leaves the revoked token finding nothing', () => {
    const { recipe, token } = linked()
    revokePublicLink(recipe.id, owner.id)
    expect(getPublicRecipe(token)).toBeNull()
    expect(publicLinkExists(token)).toBe(false)
  })

  it('gives a new token when the link is created again', () => {
    const { recipe, token } = linked()
    revokePublicLink(recipe.id, owner.id)
    expect(createPublicLink(recipe.id, owner.id)).not.toEqual({ token })
    expect(getPublicRecipe(token)).toBeNull()
  })
})

describe('publicLinkExists', () => {
  it('is true for a live token', () => {
    expect(publicLinkExists(linked().token)).toBe(true)
  })

  it('is false for an unknown token', () => {
    expect(publicLinkExists('nope')).toBe(false)
  })
})

describe('getPublicRecipe', () => {
  it('returns null for an unknown token', () => {
    expect(getPublicRecipe('nope')).toBeNull()
  })

  it('returns the recipe fields the page shows', () => {
    const { token } = linked({
      title: 'Porridge',
      description: 'Creamy',
      servings: 2,
      tags: ['breakfast'],
      coverFocusX: 20,
      coverFocusY: 80,
    })
    expect(found(token)).toMatchObject({
      title: 'Porridge',
      description: 'Creamy',
      servings: 2,
      tags: ['breakfast'],
      coverFocusX: 20,
      coverFocusY: 80,
      coverImage: null,
    })
  })

  it('includes the owner’s name only', () => {
    expect(found(linked().token).createdBy).toEqual({ name: 'Ana' })
  })

  it('returns the cover photo’s id and size', async () => {
    const { recipe, token } = linked()
    const cover = await saveImage(await pngBuffer(40, 20), recipe.id)
    db.update(schema.recipe)
      .set({ coverImageId: cover.id })
      .where(eq(schema.recipe.id, recipe.id))
      .run()
    expect(found(token).coverImage).toEqual({ id: cover.id, width: 40, height: 20 })
  })

  it('returns ingredient lines in order with name, brand, group and macros', () => {
    const { recipe, token } = linked()
    db.insert(schema.recipeIngredient)
      .values([
        {
          recipeId: recipe.id,
          ingredientId: milk.id,
          quantity: 200,
          unit: 'g',
          grams: 200,
          position: 1,
          groupName: 'Liquid',
        },
        {
          recipeId: recipe.id,
          ingredientId: oats.id,
          quantity: 50,
          unit: 'g',
          grams: 50,
          position: 0,
        },
      ])
      .run()
    expect(found(token).ingredients).toMatchObject([
      {
        quantity: 50,
        unit: 'g',
        grams: 50,
        groupName: null,
        ingredient: { name: 'Oats', brand: 'Acme' },
        macros: { kcal: 190, fiber: 5 },
      },
      { groupName: 'Liquid', ingredient: { name: 'Milk', brand: null }, macros: { kcal: 120 } },
    ])
  })

  it('does not expose the ingredient library ids or per-100 g values on lines', () => {
    const { recipe, token } = linked()
    db.insert(schema.recipeIngredient)
      .values({
        recipeId: recipe.id,
        ingredientId: oats.id,
        quantity: 1,
        unit: 'g',
        grams: 1,
        position: 0,
      })
      .run()
    const [line] = found(token).ingredients
    expect(Object.keys(line).sort()).toEqual([
      'grams',
      'groupName',
      'id',
      'ingredient',
      'macros',
      'quantity',
      'unit',
    ])
    expect(Object.keys(line.ingredient).sort()).toEqual(['brand', 'name'])
  })

  it('computes nutrition per serving and per 100 g', () => {
    const { recipe, token } = linked({ servings: 2 })
    db.insert(schema.recipeIngredient)
      .values({
        recipeId: recipe.id,
        ingredientId: oats.id,
        quantity: 100,
        unit: 'g',
        grams: 100,
        position: 0,
      })
      .run()
    expect(found(token).nutrition).toMatchObject({
      total: { kcal: 380 },
      perServing: { kcal: 190 },
      per100g: { kcal: 380 },
    })
  })

  it('returns steps in order with their photos', async () => {
    const { recipe, token } = linked()
    const photo = await saveImage(await pngBuffer(10, 10), recipe.id)
    db.insert(schema.recipeStep)
      .values([
        { recipeId: recipe.id, text: 'Serve', position: 1, imageId: photo.id },
        { recipeId: recipe.id, text: 'Simmer', position: 0 },
      ])
      .run()
    expect(found(token).steps).toMatchObject([
      { text: 'Simmer', image: null },
      { text: 'Serve', image: { id: photo.id, width: 10, height: 10 } },
    ])
  })

  it('returns only the fields the public page needs', () => {
    expect(Object.keys(found(linked().token)).sort()).toEqual([
      'cookedWeightGrams',
      'coverFocusX',
      'coverFocusY',
      'coverImage',
      'createdBy',
      'description',
      'ingredients',
      'nutrition',
      'servings',
      'steps',
      'tags',
      'title',
    ])
  })

  it('leaves out comments, notes, group shares, the owner’s email and user ids', () => {
    const { recipe, token } = linked()
    db.insert(schema.recipeComment)
      .values({ recipeId: recipe.id, userId: member.id, text: 'Secret comment' })
      .run()
    db.insert(schema.recipeNote)
      .values({ recipeId: recipe.id, userId: owner.id, text: 'Private note' })
      .run()
    const json = JSON.stringify(found(token))
    for (const hidden of [
      'Secret comment',
      'Private note',
      'Kitchen',
      kitchen.id,
      owner.email,
      owner.id,
      member.id,
      recipe.id,
    ]) {
      expect(json).not.toContain(hidden)
    }
  })

  it('leaves out the cook log and favorites', () => {
    const { recipe, token } = linked()
    db.insert(schema.recipeCook)
      .values({
        recipeId: recipe.id,
        userId: member.id,
        cookedOn: '2026-11-30',
        rating: 5,
        note: 'Secret cook note',
      })
      .run()
    db.insert(schema.recipeFavorite).values({ recipeId: recipe.id, userId: member.id }).run()
    const json = JSON.stringify(found(token))
    for (const hidden of ['Secret cook note', '2026-11-30', 'cookedOn', 'rating', 'avorite']) {
      expect(json).not.toContain(hidden)
    }
  })
})

describe('isPublicImage', () => {
  it('accepts an image of the linked recipe', async () => {
    const { recipe, token } = linked()
    const saved = await saveImage(await pngBuffer(), recipe.id)
    expect(isPublicImage(token, saved.id)).toBe(true)
  })

  it('refuses an image of another recipe', async () => {
    const { token } = linked()
    const other = await saveImage(await pngBuffer(), sharedRecipe().id)
    expect(isPublicImage(token, other.id)).toBe(false)
  })

  it('refuses an unattached image', async () => {
    const saved = await saveImage(await pngBuffer())
    expect(isPublicImage(linked().token, saved.id)).toBe(false)
  })

  it('refuses images once the link is revoked', async () => {
    const { recipe, token } = linked()
    const saved = await saveImage(await pngBuffer(), recipe.id)
    revokePublicLink(recipe.id, owner.id)
    expect(isPublicImage(token, saved.id)).toBe(false)
  })
})

describe('public links and copies', () => {
  it('are not copied with the recipe', async () => {
    const { recipe } = linked()
    const copy = await copyRecipe(recipe.id, owner.id)
    if (copy.error !== undefined) throw new Error(copy.error)
    expect(getPublicToken(copy.id, owner.id)).toBeNull()
  })

  it('are not part of the export', async () => {
    const { recipe, token } = linked()
    const doc = await buildExport({
      userId: owner.id,
      recipeIds: [recipe.id],
      includeImages: false,
    })
    expect(JSON.stringify(doc)).not.toContain(token)
  })
})
