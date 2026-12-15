import { randomBytes } from 'node:crypto'
import { and, asc, eq } from 'drizzle-orm'
import { db } from '@/db'
import { image, recipe, recipeIngredient, recipePublicLink, recipeStep } from '@/db/schema'
import { computeRecipeBreakdown } from './nutrition'
import { ownerError } from './recipes'

const photo = { columns: { id: true, width: true, height: true } } as const

export function publicUrl(token: string) {
  return new URL(`/s/${token}`, process.env.BETTER_AUTH_URL).href
}

export function publicImageUrl(token: string, imageId: string) {
  return `/s/${token}/images/${imageId}`
}

export function getPublicToken(recipeId: string, userId: string) {
  return (
    db
      .select({ token: recipePublicLink.token })
      .from(recipePublicLink)
      .innerJoin(recipe, eq(recipe.id, recipePublicLink.recipeId))
      .where(and(eq(recipePublicLink.recipeId, recipeId), eq(recipe.createdById, userId)))
      .get()?.token ?? null
  )
}

export function createPublicLink(recipeId: string, userId: string) {
  const error = ownerError(userId, recipeId)
  if (error) return { error }
  const existing = getPublicToken(recipeId, userId)
  if (existing) return { token: existing }
  const token = randomBytes(24).toString('base64url')
  db.insert(recipePublicLink).values({ recipeId, token, createdById: userId }).run()
  return { token }
}

export function revokePublicLink(recipeId: string, userId: string) {
  const error = ownerError(userId, recipeId)
  if (error) return { error }
  db.delete(recipePublicLink).where(eq(recipePublicLink.recipeId, recipeId)).run()
  return {}
}

export function publicLinkExists(token: string) {
  return Boolean(
    db
      .select({ id: recipePublicLink.id })
      .from(recipePublicLink)
      .where(eq(recipePublicLink.token, token))
      .get()
  )
}

export function getPublicRecipe(token: string) {
  const link = db
    .select({ recipeId: recipePublicLink.recipeId })
    .from(recipePublicLink)
    .where(eq(recipePublicLink.token, token))
    .get()
  if (!link) return null
  const found = db.query.recipe
    .findFirst({
      where: eq(recipe.id, link.recipeId),
      columns: {
        title: true,
        description: true,
        servings: true,
        cookedWeightGrams: true,
        tags: true,
        coverFocusX: true,
        coverFocusY: true,
      },
      with: {
        createdBy: { columns: { name: true } },
        coverImage: photo,
        ingredients: {
          columns: { id: true, quantity: true, unit: true, grams: true, groupName: true },
          orderBy: asc(recipeIngredient.position),
          with: {
            ingredient: {
              columns: {
                name: true,
                brand: true,
                kcal: true,
                protein: true,
                carbs: true,
                fat: true,
                fiber: true,
              },
            },
          },
        },
        steps: {
          columns: { id: true, text: true },
          orderBy: asc(recipeStep.position),
          with: { image: photo },
        },
      },
    })
    .sync()
  if (!found) return null

  const { contributions, ...nutrition } = computeRecipeBreakdown({
    lines: found.ingredients,
    servings: found.servings,
    cookedWeightGrams: found.cookedWeightGrams,
  })
  return {
    ...found,
    ingredients: found.ingredients.map(({ ingredient, ...line }, i) => ({
      ...line,
      ingredient: { name: ingredient.name, brand: ingredient.brand },
      macros: contributions[i],
    })),
    nutrition,
  }
}

export function isPublicImage(token: string, imageId: string) {
  return Boolean(
    db
      .select({ id: image.id })
      .from(image)
      .innerJoin(recipePublicLink, eq(recipePublicLink.recipeId, image.recipeId))
      .where(and(eq(recipePublicLink.token, token), eq(image.id, imageId)))
      .get()
  )
}
