import fs from 'node:fs'
import { asc, eq, sql } from 'drizzle-orm'
import { describe, expect, it } from 'vitest'
import type { RecipeData } from '@/lib/validation/recipe'
import { pngBuffer, setupTestDb } from '@/test/db'

const { db, schema, insertUser, insertIngredient, insertGroup, insertRecipe, shareInto } =
  await setupTestDb()
const { imagePath, saveImage } = await import('./images')
const { updateIngredient } = await import('./ingredients')
const {
  copyRecipe,
  createRecipe,
  deleteRecipe,
  getRecipeWithNutrition,
  listRecipeShares,
  listRecipes,
  listTags,
  setCoverImage,
  shareRecipe,
  unshareRecipe,
  updateRecipe,
} = await import('./recipes')

const user = insertUser()
const home = insertGroup('Home', [user.id])
const oats = insertIngredient(user.id, { name: 'Oats', kcal: 380, fiber: 10 })
const milk = insertIngredient(user.id, { name: 'Milk', kcal: 60, protein: 3.4, carbs: 4.8, fat: 3 })

function insertRecipeWith(
  values: Partial<typeof schema.recipe.$inferInsert> = {},
  lines: { ingredientId: string; grams: number; groupName?: string }[] = []
) {
  const recipe = insertRecipe(user.id, { servings: 2, ...values })
  lines.forEach((line, position) =>
    db
      .insert(schema.recipeIngredient)
      .values({ ...line, recipeId: recipe.id, quantity: line.grams, unit: 'g', position })
      .run()
  )
  return recipe
}

const porridgeLines = [
  { ingredientId: milk.id, grams: 200 },
  { ingredientId: oats.id, grams: 50 },
]

async function loaded(id: string) {
  const recipe = await getRecipeWithNutrition(id, user.id)
  if (!recipe) throw new Error('Recipe not found')
  return recipe
}

describe('getRecipeWithNutrition', () => {
  it('returns null for an unknown recipe', async () => {
    expect(await getRecipeWithNutrition('missing', user.id)).toBeNull()
  })

  it('returns null for a recipe the user cannot see', async () => {
    expect(await getRecipeWithNutrition(insertRecipeWith().id, insertUser().id)).toBeNull()
  })

  it('returns a recipe shared into one of the user’s groups', async () => {
    const friend = insertUser()
    const group = insertGroup('Friends', [user.id, friend.id])
    const { id } = insertRecipeWith()
    shareInto(id, group.id, user.id)
    expect(await getRecipeWithNutrition(id, friend.id)).toMatchObject({ id })
  })

  it('includes the creator’s name', async () => {
    const recipe = await loaded(insertRecipeWith().id)
    expect(recipe.createdBy).toEqual({ name: 'Ana' })
  })

  it('returns ingredient lines in position order with their ingredient', async () => {
    const recipe = await loaded(insertRecipeWith({}, porridgeLines).id)
    expect(recipe.ingredients.map((l) => l.ingredient.name)).toEqual(['Milk', 'Oats'])
  })

  it('returns steps in position order', async () => {
    const { id } = insertRecipeWith()
    db.insert(schema.recipeStep)
      .values([
        { recipeId: id, text: 'Second', position: 1 },
        { recipeId: id, text: 'First', position: 0 },
      ])
      .run()
    expect((await loaded(id)).steps.map((s) => s.text)).toEqual(['First', 'Second'])
  })

  it('includes the cover and step images with their dimensions', async () => {
    const cover = db.insert(schema.image).values({ width: 1600, height: 900 }).returning().get()
    const photo = db.insert(schema.image).values({ width: 600, height: 800 }).returning().get()
    const { id } = insertRecipeWith({ coverImageId: cover.id })
    db.insert(schema.recipeStep)
      .values({ recipeId: id, text: 'Plate', imageId: photo.id, position: 0 })
      .run()
    const recipe = await loaded(id)
    expect(recipe.coverImage).toMatchObject({ width: 1600, height: 900 })
    expect(recipe.steps[0].image).toMatchObject({ width: 600, height: 800 })
  })

  it('computes total nutrition from the stored grams', async () => {
    const { nutrition } = await loaded(insertRecipeWith({}, porridgeLines).id)
    expect(nutrition.total.kcal).toBeCloseTo(310)
    expect(nutrition.totalGrams).toBe(250)
  })

  it('divides nutrition across the recipe servings', async () => {
    const { nutrition } = await loaded(insertRecipeWith({ servings: 2 }, porridgeLines).id)
    expect(nutrition.perServing.kcal).toBeCloseTo(155)
  })

  it('uses the cooked weight for per-100 g values', async () => {
    const { nutrition } = await loaded(
      insertRecipeWith({ cookedWeightGrams: 310 }, porridgeLines).id
    )
    expect(nutrition.per100g.kcal).toBeCloseTo(100)
  })

  it('treats unknown fiber as zero', async () => {
    const { nutrition } = await loaded(insertRecipeWith({}, porridgeLines).id)
    expect(nutrition.total.fiber).toBeCloseTo(5)
  })

  it('attaches each line’s scaled macros', async () => {
    const recipe = await loaded(insertRecipeWith({}, porridgeLines).id)
    expect(recipe.ingredients.map((l) => l.macros.kcal)).toEqual([120, 190])
  })

  it('returns zero nutrition for a recipe without ingredients', async () => {
    const { nutrition } = await loaded(insertRecipeWith().id)
    expect(nutrition.total.kcal).toBe(0)
  })
})

describe('listRecipes', () => {
  const tag = crypto.randomUUID()
  const soup = insertRecipeWith({ title: 'Lentil soup', tags: [tag, 'dinner'] })
  const salad = insertRecipeWith({ title: 'Green salad', tags: [tag, 'vegan-friendly'] })
  const porridge = insertRecipeWith({ title: 'Porridge', servings: 2 }, porridgeLines)

  function ids(filters: { q?: string; tag?: string }) {
    return listRecipes({ userId: user.id, groupId: home.id, scope: 'all', ...filters }).map(
      (r) => r.id
    )
  }

  function search(q: string) {
    return listRecipes({ userId: user.id, groupId: home.id, scope: 'all', q })
  }

  it('lists every recipe without filters', () => {
    expect(ids({})).toEqual(expect.arrayContaining([soup.id, salad.id, porridge.id]))
  })

  it('lists the newest recipes first', () => {
    const newest = insertRecipeWith({ title: 'Newest', createdAt: new Date(Date.now() + 60_000) })
    expect(ids({})[0]).toBe(newest.id)
  })

  it('matches the search against the title, case-insensitively', () => {
    expect(ids({ q: 'LENTIL' })).toEqual([soup.id])
  })

  it('matches the search against tags', () => {
    expect(ids({ q: 'vegan' })).toEqual([salad.id])
  })

  it('treats a punctuation-only search as no search', () => {
    expect(ids({ q: '%' })).toEqual(ids({}))
  })

  it('filters by an exact tag', () => {
    expect(ids({ tag }).sort()).toEqual([soup.id, salad.id].sort())
  })

  it('does not match a partial tag in the tag filter', () => {
    expect(ids({ tag: 'dinn' })).toEqual([])
  })

  it('combines search and tag filters', () => {
    expect(ids({ q: 'salad', tag })).toEqual([salad.id])
  })

  it('computes kcal per serving from the ingredient lines', () => {
    const row = search('Porridge').find((r) => r.id === porridge.id)
    expect(row?.kcalPerServing).toBeCloseTo(155)
  })

  it('reports zero kcal for a recipe without ingredients', () => {
    expect(search('Lentil')[0].kcalPerServing).toBe(0)
  })

  it('returns tags as an array', () => {
    expect(search('Lentil')[0].tags).toEqual([tag, 'dinner'])
  })

  it('includes the owner’s id and name', () => {
    expect(search('Lentil')[0]).toMatchObject({ createdById: user.id, ownerName: 'Ana' })
  })
})

describe('listRecipes scopes', () => {
  const ana = insertUser()
  const ben = insertUser()
  const kitchen = insertGroup('Kitchen', [ana.id, ben.id])
  const other = insertGroup('Other', [ana.id, ben.id])
  const own = insertRecipe(ana.id, { title: 'Own' })
  const ownShared = insertRecipe(ana.id, { title: 'Own shared' })
  const bens = insertRecipe(ben.id, { title: 'Ben’s' })
  const bensElsewhere = insertRecipe(ben.id, { title: 'Ben’s elsewhere' })
  const bensPrivate = insertRecipe(ben.id, { title: 'Ben’s private' })
  const zoe = insertUser()
  const foreign = insertGroup('Foreign', [ben.id, zoe.id])
  const bensForeign = insertRecipe(ben.id, { title: 'Ben’s foreign' })
  shareInto(ownShared.id, kitchen.id, ana.id)
  shareInto(bens.id, kitchen.id, ben.id)
  shareInto(bensElsewhere.id, other.id, ben.id)
  shareInto(bensForeign.id, foreign.id, ben.id)

  function titles(scope: 'all' | 'mine' | 'group') {
    return listRecipes({ userId: ana.id, groupId: kitchen.id, scope })
      .map((r) => r.title)
      .sort()
  }

  it('lists own recipes and those shared into the group for all', () => {
    expect(titles('all')).toEqual([bens.title, own.title, ownShared.title].sort())
  })

  it('lists only own recipes for mine', () => {
    expect(titles('mine')).toEqual([own.title, ownShared.title].sort())
  })

  it('lists only recipes shared into the group for group', () => {
    expect(titles('group')).toEqual([bens.title, ownShared.title].sort())
  })

  it('never lists another user’s unshared recipe', () => {
    expect(titles('all')).not.toContain(bensPrivate.title)
    expect(titles('all')).not.toContain(bensElsewhere.title)
  })

  it.each(['all', 'mine', 'group'] as const)(
    'hides a recipe shared into a group the user is not in for %s',
    (scope) => {
      expect(titles(scope)).not.toContain(bensForeign.title)
    }
  )
})

describe('listTags', () => {
  const ana = insertUser()
  const kitchen = insertGroup('Kitchen', [ana.id])
  insertRecipe(ana.id, { tags: ['zesty', 'apple'] })
  insertRecipe(ana.id, { tags: ['apple'] })
  insertRecipe(insertUser().id, { tags: ['hidden'] })

  function tags() {
    return listTags({ userId: ana.id, groupId: kitchen.id })
  }

  it('includes the tags of every visible recipe', () => {
    expect(tags()).toEqual(['apple', 'zesty'])
  })

  it('leaves out tags of recipes the user cannot see', () => {
    expect(tags()).not.toContain('hidden')
  })

  it('returns a tag used by several recipes once', () => {
    expect(tags().filter((t) => t === 'apple')).toHaveLength(1)
  })
})

describe('listTags scopes', () => {
  const ana = insertUser()
  const ben = insertUser()
  const kitchen = insertGroup('Kitchen', [ana.id, ben.id])
  const foreign = insertGroup('Foreign', [ben.id])
  insertRecipe(ana.id, { tags: ['own'] })
  shareInto(insertRecipe(ana.id, { tags: ['own-shared'] }).id, kitchen.id, ana.id)
  shareInto(insertRecipe(ben.id, { tags: ['bens'] }).id, kitchen.id, ben.id)
  shareInto(insertRecipe(ben.id, { tags: ['foreign'] }).id, foreign.id, ben.id)

  function tags(scope: 'all' | 'mine' | 'group') {
    return listTags({ userId: ana.id, groupId: kitchen.id, scope })
  }

  it('includes own and group tags for all', () => {
    expect(tags('all')).toEqual(['bens', 'own', 'own-shared'])
  })

  it('includes only tags of own recipes for mine', () => {
    expect(tags('mine')).toEqual(['own', 'own-shared'])
  })

  it('includes only tags of recipes shared into the group for group', () => {
    expect(tags('group')).toEqual(['bens', 'own-shared'])
  })

  it('defaults to all', () => {
    expect(listTags({ userId: ana.id, groupId: kitchen.id })).toEqual(tags('all'))
  })
})

describe('createRecipe', () => {
  it('stores grams for a tablespoon line using the ingredient density', () => {
    const cream = insertIngredient(user.id, { name: 'Cream', density: 1.03 })
    const result = createRecipe(user.id, {
      title: 'Coffee',
      description: null,
      servings: 1,
      cookedWeightGrams: null,
      tags: [],
      coverImageId: null,
      ingredients: [{ ingredientId: cream.id, quantity: 2, unit: 'tbsp', groupName: null }],
      steps: [],
    })
    if (result.error !== undefined) throw new Error(result.error)
    const line = db
      .select({ grams: schema.recipeIngredient.grams })
      .from(schema.recipeIngredient)
      .where(eq(schema.recipeIngredient.recipeId, result.id))
      .get()
    expect(line?.grams).toBeCloseTo(30.9)
  })
})

const emptyRecipe: RecipeData = {
  title: 'Toast',
  description: null,
  servings: 1,
  cookedWeightGrams: null,
  tags: [],
  coverImageId: null,
  ingredients: [],
  steps: [],
}

describe('image focus', () => {
  function newImage() {
    return db.insert(schema.image).values({ width: 800, height: 600 }).returning().get().id
  }

  function focusOf(id: string) {
    const recipe = db
      .select({ x: schema.recipe.coverFocusX, y: schema.recipe.coverFocusY })
      .from(schema.recipe)
      .where(eq(schema.recipe.id, id))
      .get()
    const steps = db
      .select({ x: schema.recipeStep.imageFocusX, y: schema.recipeStep.imageFocusY })
      .from(schema.recipeStep)
      .where(eq(schema.recipeStep.recipeId, id))
      .orderBy(asc(schema.recipeStep.position))
      .all()
    return { cover: recipe, steps }
  }

  function created(values: Partial<RecipeData> = {}) {
    const result = createRecipe(user.id, { ...emptyRecipe, ...values })
    if (result.error !== undefined) throw new Error(result.error)
    return result.id
  }

  it('saves the cover and step focus points on create', () => {
    const id = created({
      coverImageId: newImage(),
      coverFocusX: 10,
      coverFocusY: 90,
      steps: [{ text: 'Plate', imageId: newImage(), imageFocusX: 25, imageFocusY: 75 }],
    })
    expect(focusOf(id)).toEqual({ cover: { x: 10, y: 90 }, steps: [{ x: 25, y: 75 }] })
  })

  it('centres the focus points when create omits them', () => {
    const id = created({
      coverImageId: newImage(),
      steps: [{ text: 'Plate', imageId: newImage() }],
    })
    expect(focusOf(id)).toEqual({ cover: { x: 50, y: 50 }, steps: [{ x: 50, y: 50 }] })
  })

  it('saves new focus points on update', async () => {
    const cover = newImage()
    const photo = newImage()
    const id = created({ coverImageId: cover, steps: [{ text: 'Plate', imageId: photo }] })
    await updateRecipe(id, user.id, {
      ...emptyRecipe,
      coverImageId: cover,
      coverFocusX: 0,
      coverFocusY: 100,
      steps: [{ text: 'Plate', imageId: photo, imageFocusX: 100, imageFocusY: 0 }],
    })
    expect(focusOf(id)).toEqual({ cover: { x: 0, y: 100 }, steps: [{ x: 100, y: 0 }] })
  })

  it('keeps the focus points of unchanged images when update omits them', async () => {
    const cover = newImage()
    const first = newImage()
    const second = newImage()
    const id = created({
      coverImageId: cover,
      coverFocusX: 10,
      coverFocusY: 20,
      steps: [
        { text: 'Mix', imageId: first, imageFocusX: 30, imageFocusY: 40 },
        { text: 'Bake', imageId: second, imageFocusX: 60, imageFocusY: 70 },
      ],
    })
    await updateRecipe(id, user.id, {
      ...emptyRecipe,
      coverImageId: cover,
      steps: [
        { text: 'Bake first', imageId: second },
        { text: 'Mix after', imageId: first },
      ],
    })
    expect(focusOf(id)).toEqual({
      cover: { x: 10, y: 20 },
      steps: [
        { x: 60, y: 70 },
        { x: 30, y: 40 },
      ],
    })
  })

  it('centres the focus points of replaced images when update omits them', async () => {
    const id = created({
      coverImageId: newImage(),
      coverFocusX: 10,
      coverFocusY: 20,
      steps: [{ text: 'Plate', imageId: newImage(), imageFocusX: 30, imageFocusY: 40 }],
    })
    await updateRecipe(id, user.id, {
      ...emptyRecipe,
      coverImageId: newImage(),
      steps: [{ text: 'Plate', imageId: newImage() }],
    })
    expect(focusOf(id)).toEqual({ cover: { x: 50, y: 50 }, steps: [{ x: 50, y: 50 }] })
  })

  it('centres the cover focus when setCoverImage swaps the photo', async () => {
    const id = created({ coverImageId: newImage(), coverFocusX: 10, coverFocusY: 20 })
    await setCoverImage(id, user.id, newImage())
    expect(focusOf(id).cover).toEqual({ x: 50, y: 50 })
  })

  it('keeps the cover focus when setCoverImage sets the same photo', async () => {
    const cover = newImage()
    const id = created({ coverImageId: cover, coverFocusX: 10, coverFocusY: 20 })
    await setCoverImage(id, user.id, cover)
    expect(focusOf(id).cover).toEqual({ x: 10, y: 20 })
  })
})

describe('owner-only changes', () => {
  const owner = insertUser()
  const friend = insertUser()
  const kitchen = insertGroup('Kitchen', [owner.id, friend.id])

  function sharedRecipe() {
    const recipe = insertRecipe(owner.id, { title: 'Shared' })
    shareInto(recipe.id, kitchen.id, owner.id)
    return recipe
  }

  function titleOf(id: string) {
    return db
      .select({ title: schema.recipe.title })
      .from(schema.recipe)
      .where(eq(schema.recipe.id, id))
      .get()?.title
  }

  it('lets a member it is shared with update the recipe', async () => {
    const { id } = sharedRecipe()
    expect(await updateRecipe(id, friend.id, emptyRecipe)).toEqual({ id })
    expect(titleOf(id)).toBe('Toast')
  })

  it('reports a recipe the user cannot see as not found', async () => {
    const { id } = sharedRecipe()
    expect(await updateRecipe(id, insertUser().id, emptyRecipe)).toEqual({
      error: 'Recipe not found',
    })
  })

  it('lets the owner update the recipe', async () => {
    const { id } = sharedRecipe()
    expect(await updateRecipe(id, owner.id, emptyRecipe)).toEqual({ id })
    expect(titleOf(id)).toBe('Toast')
  })

  it('refuses to delete a recipe for a member it is shared with', async () => {
    const { id } = sharedRecipe()
    expect(await deleteRecipe(id, friend.id)).toEqual({
      error: 'Only the owner can delete or share this recipe',
    })
    expect(titleOf(id)).toBe('Shared')
  })

  it('lets a member it is shared with set the cover', async () => {
    const { id } = sharedRecipe()
    expect(await setCoverImage(id, friend.id, null)).toEqual({})
  })

  it('reports the cover of a recipe the user cannot see as not found', async () => {
    const { id } = sharedRecipe()
    expect(await setCoverImage(id, insertUser().id, null)).toEqual({
      error: 'Recipe not found',
    })
  })
})

describe('image references', () => {
  const other = insertUser()

  async function othersImage() {
    const photo = await saveImage(await pngBuffer())
    const recipe = insertRecipe(other.id, { title: 'Private', coverImageId: photo.id })
    db.update(schema.image).set({ recipeId: recipe.id }).where(eq(schema.image.id, photo.id)).run()
    return photo.id
  }

  function imageRow(id: string) {
    return db.select().from(schema.image).where(eq(schema.image.id, id)).get()
  }

  function created(values: Partial<RecipeData> = {}) {
    const result = createRecipe(user.id, { ...emptyRecipe, ...values })
    if (result.error !== undefined) throw new Error(result.error)
    return result.id
  }

  it('attaches a fresh upload used as the cover on create', async () => {
    const photo = await saveImage(await pngBuffer())
    const id = created({ coverImageId: photo.id })
    expect(imageRow(photo.id)?.recipeId).toBe(id)
  })

  it('refuses to create a recipe with another recipe’s image as the cover', async () => {
    const photo = await othersImage()
    expect(createRecipe(user.id, { ...emptyRecipe, coverImageId: photo })).toEqual({
      error: 'Invalid image id',
    })
  })

  it('refuses to create a recipe with another recipe’s image on a step', async () => {
    const photo = await othersImage()
    expect(
      createRecipe(user.id, { ...emptyRecipe, steps: [{ text: 'Plate', imageId: photo }] })
    ).toEqual({ error: 'Invalid image id' })
  })

  it('refuses an image id that does not exist', () => {
    expect(createRecipe(user.id, { ...emptyRecipe, coverImageId: 'missing' })).toEqual({
      error: 'Invalid image id',
    })
  })

  it('refuses to update a recipe to use another recipe’s image', async () => {
    const id = created()
    const photo = await othersImage()
    expect(await updateRecipe(id, user.id, { ...emptyRecipe, coverImageId: photo })).toEqual({
      error: 'Invalid image id',
    })
    expect(imageRow(photo)?.recipeId).not.toBe(id)
  })

  it('keeps accepting the recipe’s own images on update', async () => {
    const cover = await saveImage(await pngBuffer())
    const step = await saveImage(await pngBuffer())
    const id = created({ coverImageId: cover.id, steps: [{ text: 'Plate', imageId: step.id }] })
    expect(
      await updateRecipe(id, user.id, {
        ...emptyRecipe,
        coverImageId: cover.id,
        steps: [{ text: 'Plate', imageId: step.id }],
      })
    ).toEqual({ id })
  })

  it('refuses to set another recipe’s image as the cover', async () => {
    const id = created()
    const photo = await othersImage()
    expect(await setCoverImage(id, user.id, photo)).toEqual({ error: 'Invalid image id' })
    expect(
      db.select().from(schema.recipe).where(eq(schema.recipe.id, id)).get()?.coverImageId
    ).toBe(null)
  })

  it('keeps another recipe’s image when a cover that pointed at it is replaced', async () => {
    const photo = await othersImage()
    const mine = insertRecipe(user.id, { coverImageId: photo })
    expect(await setCoverImage(mine.id, user.id, null)).toEqual({})
    expect(imageRow(photo)).toBeDefined()
    expect(fs.existsSync(imagePath(photo))).toBe(true)
  })

  it('still deletes the recipe’s own previous cover', async () => {
    const photo = await saveImage(await pngBuffer())
    const id = created({ coverImageId: photo.id })
    await setCoverImage(id, user.id, null)
    expect(imageRow(photo.id)).toBeUndefined()
  })
})

describe('copyRecipe', () => {
  const owner = insertUser()
  const friend = insertUser()
  const kitchen = insertGroup('Kitchen', [owner.id, friend.id])

  async function sharedRecipeWithImages() {
    const cover = await saveImage(await pngBuffer())
    const stepImage = await saveImage(await pngBuffer())
    const recipe = insertRecipe(owner.id, {
      title: 'Pie',
      description: 'Flaky',
      servings: 4,
      tags: ['baking'],
      coverImageId: cover.id,
      coverFocusX: 10,
      coverFocusY: 20,
    })
    db.update(schema.image).set({ recipeId: recipe.id }).where(eq(schema.image.id, cover.id)).run()
    db.update(schema.image)
      .set({ recipeId: recipe.id })
      .where(eq(schema.image.id, stepImage.id))
      .run()
    db.insert(schema.recipeIngredient)
      .values([
        {
          recipeId: recipe.id,
          ingredientId: oats.id,
          quantity: 1,
          unit: 'g',
          grams: 1,
          position: 0,
        },
        {
          recipeId: recipe.id,
          ingredientId: milk.id,
          quantity: 2,
          unit: 'g',
          grams: 2,
          groupName: 'Wet',
          position: 1,
        },
      ])
      .run()
    db.insert(schema.recipeStep)
      .values([
        { recipeId: recipe.id, text: 'Mix', position: 0 },
        {
          recipeId: recipe.id,
          text: 'Bake',
          imageId: stepImage.id,
          imageFocusX: 30,
          imageFocusY: 40,
          position: 1,
        },
      ])
      .run()
    shareInto(recipe.id, kitchen.id, owner.id)
    return { recipe, cover, stepImage }
  }

  async function copied(recipeId: string, userId = friend.id) {
    const result = await copyRecipe(recipeId, userId)
    if (result.error !== undefined) throw new Error(result.error)
    const copy = db.select().from(schema.recipe).where(eq(schema.recipe.id, result.id)).get()
    if (!copy) throw new Error('Copy not found')
    return copy
  }

  it('copies the recipe fields with the title unchanged', async () => {
    const { recipe } = await sharedRecipeWithImages()
    expect(await copied(recipe.id)).toMatchObject({
      title: 'Pie',
      description: 'Flaky',
      servings: 4,
      tags: ['baking'],
    })
  })

  it('makes the copying user the owner', async () => {
    const { recipe } = await sharedRecipeWithImages()
    expect((await copied(recipe.id)).createdById).toBe(friend.id)
  })

  it('does not share the copy into any group', async () => {
    const { recipe } = await sharedRecipeWithImages()
    expect(listRecipeShares((await copied(recipe.id)).id)).toEqual([])
  })

  it('copies the ingredient lines', async () => {
    const { recipe } = await sharedRecipeWithImages()
    const copy = await copied(recipe.id)
    const lines = db
      .select({
        ingredientId: schema.recipeIngredient.ingredientId,
        groupName: schema.recipeIngredient.groupName,
        position: schema.recipeIngredient.position,
      })
      .from(schema.recipeIngredient)
      .where(eq(schema.recipeIngredient.recipeId, copy.id))
      .orderBy(asc(schema.recipeIngredient.position))
      .all()
    expect(lines).toEqual([
      { ingredientId: oats.id, groupName: null, position: 0 },
      { ingredientId: milk.id, groupName: 'Wet', position: 1 },
    ])
  })

  it('copies the steps', async () => {
    const { recipe } = await sharedRecipeWithImages()
    const copy = await copied(recipe.id)
    const steps = db
      .select({ text: schema.recipeStep.text })
      .from(schema.recipeStep)
      .where(eq(schema.recipeStep.recipeId, copy.id))
      .orderBy(asc(schema.recipeStep.position))
      .all()
    expect(steps.map((s) => s.text)).toEqual(['Mix', 'Bake'])
  })

  it('copies the cover image into a new image file', async () => {
    const { recipe, cover } = await sharedRecipeWithImages()
    const copy = await copied(recipe.id)
    expect(copy.coverImageId).not.toBe(cover.id)
    expect(fs.readFileSync(imagePath(copy.coverImageId ?? ''))).toEqual(
      fs.readFileSync(imagePath(cover.id))
    )
  })

  it('attaches the copied images to the copy', async () => {
    const { recipe } = await sharedRecipeWithImages()
    const copy = await copied(recipe.id)
    const images = db.select().from(schema.image).where(eq(schema.image.recipeId, copy.id)).all()
    expect(images).toHaveLength(2)
  })

  it('points step images at the copied image', async () => {
    const { recipe, stepImage } = await sharedRecipeWithImages()
    const copy = await copied(recipe.id)
    const step = db
      .select({ imageId: schema.recipeStep.imageId })
      .from(schema.recipeStep)
      .where(eq(schema.recipeStep.recipeId, copy.id))
      .orderBy(asc(schema.recipeStep.position))
      .all()[1]
    expect(step.imageId).not.toBe(stepImage.id)
    expect(fs.existsSync(imagePath(step.imageId ?? ''))).toBe(true)
  })

  it('copies the cover and step focus points', async () => {
    const { recipe } = await sharedRecipeWithImages()
    const copy = await copied(recipe.id)
    expect(copy).toMatchObject({ coverFocusX: 10, coverFocusY: 20 })
    const steps = db
      .select({ x: schema.recipeStep.imageFocusX, y: schema.recipeStep.imageFocusY })
      .from(schema.recipeStep)
      .where(eq(schema.recipeStep.recipeId, copy.id))
      .orderBy(asc(schema.recipeStep.position))
      .all()
    expect(steps).toEqual([
      { x: 50, y: 50 },
      { x: 30, y: 40 },
    ])
  })

  it('keeps the original images when the copy is deleted', async () => {
    const { recipe, cover } = await sharedRecipeWithImages()
    const copy = await copied(recipe.id)
    await deleteRecipe(copy.id, friend.id)
    expect(fs.existsSync(imagePath(cover.id))).toBe(true)
  })

  it('refuses a recipe the user cannot see', async () => {
    const { recipe } = await sharedRecipeWithImages()
    expect(await copyRecipe(recipe.id, insertUser().id)).toEqual({ error: 'Recipe not found' })
  })
})

describe('shareRecipe and unshareRecipe', () => {
  const owner = insertUser()
  const friend = insertUser()
  const kitchen = insertGroup('Kitchen', [owner.id, friend.id])

  it('shares the recipe into a group the owner is in', () => {
    const recipe = insertRecipe(owner.id)
    expect(shareRecipe(recipe.id, kitchen.id, owner.id)).toEqual({})
    expect(listRecipeShares(recipe.id)).toEqual([{ groupId: kitchen.id, name: 'Kitchen' }])
  })

  it('ignores sharing into the same group twice', () => {
    const recipe = insertRecipe(owner.id)
    shareRecipe(recipe.id, kitchen.id, owner.id)
    expect(shareRecipe(recipe.id, kitchen.id, owner.id)).toEqual({})
    expect(listRecipeShares(recipe.id)).toHaveLength(1)
  })

  it('refuses a group the owner is not in', () => {
    const recipe = insertRecipe(owner.id)
    const foreign = insertGroup('Foreign', [insertUser().id])
    expect(shareRecipe(recipe.id, foreign.id, owner.id)).toEqual({ error: 'Group not found' })
  })

  it('refuses a user who does not own the recipe', () => {
    const recipe = insertRecipe(owner.id)
    shareInto(recipe.id, kitchen.id, owner.id)
    const other = insertGroup('Other', [friend.id])
    expect(shareRecipe(recipe.id, other.id, friend.id)).toEqual({
      error: 'Only the owner can delete or share this recipe',
    })
  })

  it('unshares the recipe', () => {
    const recipe = insertRecipe(owner.id)
    shareInto(recipe.id, kitchen.id, owner.id)
    expect(unshareRecipe(recipe.id, kitchen.id, owner.id)).toEqual({})
    expect(listRecipeShares(recipe.id)).toEqual([])
  })

  it('refuses to unshare for a non-owner', () => {
    const recipe = insertRecipe(owner.id)
    shareInto(recipe.id, kitchen.id, owner.id)
    expect(unshareRecipe(recipe.id, kitchen.id, friend.id)).toEqual({
      error: 'Only the owner can delete or share this recipe',
    })
    expect(listRecipeShares(recipe.id)).toHaveLength(1)
  })
})

function searchKitchen(name: string) {
  const cook = insertUser()
  const kitchen = insertGroup(name, [cook.id])

  function searchable(
    values: Partial<typeof schema.recipe.$inferInsert>,
    ingredientIds: string[] = [],
    steps: string[] = []
  ) {
    const recipe = insertRecipe(cook.id, values)
    ingredientIds.forEach((ingredientId, position) =>
      db
        .insert(schema.recipeIngredient)
        .values({ recipeId: recipe.id, ingredientId, quantity: 1, unit: 'g', grams: 1, position })
        .run()
    )
    steps.forEach((text, position) =>
      db.insert(schema.recipeStep).values({ recipeId: recipe.id, text, position }).run()
    )
    return recipe
  }

  function find(q: string, filters: Partial<Parameters<typeof listRecipes>[0]> = {}) {
    return listRecipes({ userId: cook.id, groupId: kitchen.id, scope: 'all', q, ...filters }).map(
      (r) => r.title
    )
  }

  return { cook, kitchen, searchable, find }
}

describe('listRecipes full-text search', () => {
  const { cook, searchable, find } = searchKitchen('Search')
  const chicken = insertIngredient(cook.id, { name: 'Chicken thigh' })
  const jalapeno = insertIngredient(cook.id, { name: 'Jalapeño' })
  const lime = insertIngredient(cook.id, { name: 'Limón' })
  searchable(
    {
      title: 'Chicken soup',
      description: 'A warming bowl for cold nights',
      tags: ['dinner'],
      createdAt: new Date(1000),
    },
    [chicken.id],
    ['Simmer gently for an hour']
  )
  searchable(
    { title: 'Salsa verde', tags: ['mexicana'], createdAt: new Date(2000) },
    [jalapeno.id, lime.id],
    ['Blend it']
  )
  searchable({ title: 'Café de olla', description: 'Con piloncillo', createdAt: new Date(3000) })

  it('matches a word in the title', () => {
    expect(find('soup')).toEqual(['Chicken soup'])
  })

  it('matches a word in the description', () => {
    expect(find('warming')).toEqual(['Chicken soup'])
  })

  it('matches a tag', () => {
    expect(find('mexicana')).toEqual(['Salsa verde'])
  })

  it('matches an ingredient name', () => {
    expect(find('thigh')).toEqual(['Chicken soup'])
  })

  it('matches the text of a step', () => {
    expect(find('simmer')).toEqual(['Chicken soup'])
  })

  it('ignores case', () => {
    expect(find('SALSA')).toEqual(['Salsa verde'])
  })

  it('finds an accented ingredient from a query without accents', () => {
    expect(find('jalapeno')).toEqual(['Salsa verde'])
    expect(find('limon')).toEqual(['Salsa verde'])
  })

  it('finds an accented title from a query without accents', () => {
    expect(find('cafe')).toEqual(['Café de olla'])
  })

  it('finds unaccented text from an accented query', () => {
    expect(find('sálsa')).toEqual(['Salsa verde'])
  })

  it('matches the start of a word as the user types', () => {
    expect(find('chick')).toEqual(['Chicken soup'])
  })

  it('does not match the middle of a word', () => {
    expect(find('icken')).toEqual([])
  })

  it('requires every word of the query to match', () => {
    expect(find('chicken blend')).toEqual([])
  })

  it('matches words found in different fields of the same recipe', () => {
    expect(find('chicken simmer dinner')).toEqual(['Chicken soup'])
  })

  it.each([
    ['"chicken soup"', ['Chicken soup']],
    ['-soup', ['Chicken soup']],
    ['chick*', ['Chicken soup']],
    ['soup^', ['Chicken soup']],
    ['(soup)', ['Chicken soup']],
    ['chicken OR salsa', []],
    ['chicken NOT salsa', []],
    ['title:salsa', []],
    ['NEAR(chicken soup)', []],
    ['"', ['Café de olla', 'Salsa verde', 'Chicken soup']],
  ])('treats %j as plain words', (q, titles) => {
    expect(find(q)).toEqual(titles)
  })

  it('keeps the tag filter alongside the search', () => {
    expect(find('chicken', { tag: 'dinner' })).toEqual(['Chicken soup'])
    expect(find('chicken', { tag: 'mexicana' })).toEqual([])
  })
})

describe('listRecipes search ranking', () => {
  const { searchable, find } = searchKitchen('Ranking')
  searchable({ title: 'Rice pudding', createdAt: new Date(1000) })
  searchable({ title: 'Black beans', createdAt: new Date(2000) }, [], ['Serve over rice'])

  it('ranks a title match above a match in another field', () => {
    expect(find('rice')).toEqual(['Rice pudding', 'Black beans'])
  })

  it('uses a chosen sort instead of relevance', () => {
    expect(find('rice', { sort: 'newest' })).toEqual(['Black beans', 'Rice pudding'])
  })

  it('keeps the newest first without a search', () => {
    expect(find('')).toEqual(['Black beans', 'Rice pudding'])
  })
})

describe('listRecipes search scope', () => {
  const ana = insertUser()
  const ben = insertUser()
  const kitchen = insertGroup('Scope kitchen', [ana.id, ben.id])
  const foreign = insertGroup('Scope foreign', [ben.id])
  insertRecipe(ana.id, { title: 'Ana’s zucchini' })
  shareInto(insertRecipe(ben.id, { title: 'Ben’s shared zucchini' }).id, kitchen.id, ben.id)
  insertRecipe(ben.id, { title: 'Ben’s private zucchini' })
  shareInto(insertRecipe(ben.id, { title: 'Ben’s foreign zucchini' }).id, foreign.id, ben.id)

  function find(scope: 'all' | 'mine' | 'group') {
    return listRecipes({ userId: ana.id, groupId: kitchen.id, scope, q: 'zucchini' })
      .map((r) => r.title)
      .sort()
  }

  it.each([
    ['all', ['Ana’s zucchini', 'Ben’s shared zucchini']],
    ['mine', ['Ana’s zucchini']],
    ['group', ['Ben’s shared zucchini']],
  ] as const)('only finds recipes inside the %s scope', (scope, titles) => {
    expect(find(scope)).toEqual(titles)
  })
})

describe('search index', () => {
  const { cook, searchable, find } = searchKitchen('Index')
  const flour = insertIngredient(cook.id, { name: 'Spelt flour' })
  const yeast = insertIngredient(cook.id, { name: 'Dry yeast' })

  function created(values: Partial<RecipeData>) {
    const result = createRecipe(cook.id, { ...emptyRecipe, ...values })
    if (result.error !== undefined) throw new Error(result.error)
    return result.id
  }

  function indexRows(recipeId: string) {
    return db.all(sql`select recipe_id from recipe_search where recipe_id = ${recipeId}`)
  }

  it('indexes a recipe created through createRecipe', () => {
    created({
      title: 'Flatbread',
      ingredients: [{ ingredientId: flour.id, quantity: 200, unit: 'g', groupName: null }],
      steps: [{ text: 'Knead the dough', imageId: null }],
    })
    expect(find('knead')).toEqual(['Flatbread'])
    expect(find('spelt')).toEqual(['Flatbread'])
  })

  it('reindexes a recipe whose title changes', async () => {
    const id = created({ title: 'Brioche' })
    await updateRecipe(id, cook.id, { ...emptyRecipe, title: 'Focaccia' })
    expect(find('brioche')).toEqual([])
    expect(find('focaccia')).toEqual(['Focaccia'])
  })

  it('reindexes the steps and lines an update replaces', async () => {
    const id = created({
      title: 'Rolls',
      ingredients: [{ ingredientId: flour.id, quantity: 200, unit: 'g', groupName: null }],
      steps: [{ text: 'Proof overnight', imageId: null }],
    })
    await updateRecipe(id, cook.id, {
      ...emptyRecipe,
      title: 'Rolls',
      ingredients: [{ ingredientId: yeast.id, quantity: 7, unit: 'g', groupName: null }],
      steps: [{ text: 'Shape quickly', imageId: null }],
    })
    expect(find('rolls overnight')).toEqual([])
    expect(find('rolls spelt')).toEqual([])
    expect(find('rolls shape yeast')).toEqual(['Rolls'])
  })

  it('reindexes a recipe whose tags change', () => {
    const recipe = searchable({ title: 'Tagged loaf' })
    db.update(schema.recipe)
      .set({ tags: ['sourdough'] })
      .where(eq(schema.recipe.id, recipe.id))
      .run()
    expect(find('sourdough')).toEqual(['Tagged loaf'])
  })

  it('removes a deleted recipe from the index', async () => {
    const recipe = searchable({ title: 'Doomed bagel' }, [flour.id], ['Boil'])
    await deleteRecipe(recipe.id, cook.id)
    expect(indexRows(recipe.id)).toEqual([])
  })

  it('indexes a step added on its own', () => {
    const recipe = searchable({ title: 'Pretzel' })
    db.insert(schema.recipeStep)
      .values({ recipeId: recipe.id, text: 'Dip in lye', position: 0 })
      .run()
    expect(find('lye')).toEqual(['Pretzel'])
  })

  it('reindexes an edited step', () => {
    const recipe = searchable({ title: 'Ciabatta' }, [], ['Fold gently'])
    db.update(schema.recipeStep)
      .set({ text: 'Stretch gently' })
      .where(eq(schema.recipeStep.recipeId, recipe.id))
      .run()
    expect(find('fold')).toEqual([])
    expect(find('stretch')).toEqual(['Ciabatta'])
  })

  it('reindexes after a step is removed', () => {
    const recipe = searchable({ title: 'Baguette' }, [], ['Score deeply'])
    db.delete(schema.recipeStep).where(eq(schema.recipeStep.recipeId, recipe.id)).run()
    expect(find('score')).toEqual([])
    expect(find('baguette')).toEqual(['Baguette'])
  })

  it('indexes an ingredient line added on its own', () => {
    const recipe = searchable({ title: 'Pizza base' })
    db.insert(schema.recipeIngredient)
      .values({
        recipeId: recipe.id,
        ingredientId: yeast.id,
        quantity: 1,
        unit: 'g',
        grams: 1,
        position: 0,
      })
      .run()
    expect(find('pizza yeast')).toEqual(['Pizza base'])
  })

  it('reindexes a line that switches ingredient', () => {
    const recipe = searchable({ title: 'Crackers' }, [flour.id])
    db.update(schema.recipeIngredient)
      .set({ ingredientId: yeast.id })
      .where(eq(schema.recipeIngredient.recipeId, recipe.id))
      .run()
    expect(find('crackers spelt')).toEqual([])
    expect(find('crackers yeast')).toEqual(['Crackers'])
  })

  it('reindexes after a line is removed', () => {
    const recipe = searchable({ title: 'Pita' }, [flour.id])
    db.delete(schema.recipeIngredient).where(eq(schema.recipeIngredient.recipeId, recipe.id)).run()
    expect(find('pita spelt')).toEqual([])
  })

  it('reindexes the recipes that use an ingredient when it is renamed', () => {
    const shallot = insertIngredient(cook.id, { name: 'Banana shallot' })
    searchable({ title: 'Vinaigrette' }, [shallot.id])
    const { brand, category, kcal, protein, carbs, fat, fiber, density, source, sourceId } = shallot
    const renamed = { brand, category, kcal, protein, carbs, fat, fiber, density, source, sourceId }
    expect(
      updateIngredient(cook.id, shallot.id, { ...renamed, name: 'Echalion', units: [] })
    ).toEqual({ id: shallot.id })
    expect(find('shallot')).toEqual([])
    expect(find('echalion')).toEqual(['Vinaigrette'])
  })

  it('indexes a copied recipe', async () => {
    const recipe = searchable({ title: 'Grissini' }, [], ['Roll thin'])
    const result = await copyRecipe(recipe.id, cook.id)
    expect(result).toHaveProperty('id')
    expect(find('grissini thin')).toEqual(['Grissini', 'Grissini'])
  })
})

describe('listRecipes favorites, ratings and sorting', () => {
  const uma = insertUser()
  const ben = insertUser()
  const kitchen = insertGroup('Sorting', [uma.id, ben.id])
  const apple = insertRecipe(uma.id, { title: 'Apple tart', createdAt: new Date(1000) })
  const arbol = insertRecipe(uma.id, { title: 'Árbol de pan', createdAt: new Date(2000) })
  const banana = insertRecipe(uma.id, { title: 'banana bread', createdAt: new Date(3000) })
  const zucchini = insertRecipe(uma.id, { title: 'Zucchini fritters', createdAt: new Date(4000) })
  shareInto(zucchini.id, kitchen.id, uma.id)
  db.insert(schema.recipeFavorite)
    .values([
      { userId: uma.id, recipeId: apple.id },
      { userId: uma.id, recipeId: banana.id },
      { userId: ben.id, recipeId: zucchini.id },
    ])
    .run()
  db.insert(schema.recipeCook)
    .values([
      { recipeId: apple.id, userId: uma.id, cookedOn: '2026-01-05', rating: 3 },
      { recipeId: apple.id, userId: ben.id, cookedOn: '2026-03-01', rating: 5 },
      { recipeId: arbol.id, userId: uma.id, cookedOn: '2026-02-01', rating: null },
      { recipeId: banana.id, userId: uma.id, cookedOn: '2026-01-10', rating: 2 },
    ])
    .run()

  function list(userId: string, filters: Partial<Parameters<typeof listRecipes>[0]> = {}) {
    return listRecipes({ userId, groupId: kitchen.id, scope: 'all', ...filters })
  }

  function titles(userId: string, filters: Partial<Parameters<typeof listRecipes>[0]> = {}) {
    return list(userId, filters).map((r) => r.title)
  }

  it('lists only the user’s favorites with the favorites filter', () => {
    expect(titles(uma.id, { favorites: true })).toEqual(['banana bread', 'Apple tart'])
  })

  it('keeps favorites private to the user who set them', () => {
    expect(titles(ben.id, { favorites: true })).toEqual(['Zucchini fritters'])
    expect(list(uma.id).find((r) => r.id === zucchini.id)?.isFavorite).toBe(false)
  })

  it('flags the user’s favorites on each row', () => {
    expect(list(uma.id).map((r) => [r.title, r.isFavorite])).toEqual([
      ['Zucchini fritters', false],
      ['banana bread', true],
      ['Árbol de pan', false],
      ['Apple tart', true],
    ])
  })

  it('combines the favorites filter with the search', () => {
    expect(titles(uma.id, { favorites: true, q: 'apple' })).toEqual(['Apple tart'])
  })

  it('combines the favorites filter with the scope', () => {
    expect(titles(uma.id, { favorites: true, scope: 'group' })).toEqual([])
  })

  it('averages the ratings from everyone, ignoring unrated entries', () => {
    expect(list(uma.id).map((r) => [r.title, r.averageRating])).toEqual([
      ['Zucchini fritters', null],
      ['banana bread', 2],
      ['Árbol de pan', null],
      ['Apple tart', 4],
    ])
  })

  it('reports the latest cooked date from everyone', () => {
    expect(list(uma.id).find((r) => r.id === apple.id)?.lastCookedOn).toBe('2026-03-01')
  })

  it('sorts by the most recently cooked, uncooked recipes last', () => {
    expect(titles(uma.id, { sort: 'cooked' })).toEqual([
      'Apple tart',
      'Árbol de pan',
      'banana bread',
      'Zucchini fritters',
    ])
  })

  it('sorts by the average rating, unrated recipes last', () => {
    expect(titles(uma.id, { sort: 'rating' })).toEqual([
      'Apple tart',
      'banana bread',
      'Zucchini fritters',
      'Árbol de pan',
    ])
  })

  it('sorts by title ignoring case and accents', () => {
    expect(titles(uma.id, { sort: 'title' })).toEqual([
      'Apple tart',
      'Árbol de pan',
      'banana bread',
      'Zucchini fritters',
    ])
  })
})
