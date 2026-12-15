import { desc, eq } from 'drizzle-orm'
import { db } from '@/db'
import { recipeCook } from '@/db/schema'
import { canViewRecipe } from './access'
import type { CookData } from './validation/cook'

export function listCooks(userId: string, recipeId: string) {
  if (!canViewRecipe(userId, recipeId)) return []
  return db.query.recipeCook
    .findMany({
      where: eq(recipeCook.recipeId, recipeId),
      orderBy: [desc(recipeCook.cookedOn), desc(recipeCook.createdAt)],
      with: { user: { columns: { name: true } } },
    })
    .sync()
}

export function summarizeCooks(cooks: { cookedOn: string; rating: number | null }[]) {
  const ratings = cooks.flatMap((cook) => (cook.rating === null ? [] : [cook.rating]))
  return {
    count: cooks.length,
    lastCookedOn:
      cooks
        .map((cook) => cook.cookedOn)
        .sort()
        .at(-1) ?? null,
    averageRating: ratings.length ? ratings.reduce((sum, r) => sum + r, 0) / ratings.length : null,
    ratingCount: ratings.length,
  }
}

export function logCook(userId: string, { recipeId, ...entry }: CookData) {
  if (!canViewRecipe(userId, recipeId)) return { error: 'Recipe not found' }
  return db
    .insert(recipeCook)
    .values({ ...entry, recipeId, userId })
    .returning({ id: recipeCook.id })
    .get()
}

export function deleteCook(userId: string, id: string) {
  const cook = db
    .select({ userId: recipeCook.userId, recipeId: recipeCook.recipeId })
    .from(recipeCook)
    .where(eq(recipeCook.id, id))
    .get()
  if (!cook) return { error: 'Cook entry not found' }
  if (cook.userId !== userId) return { error: 'You can only delete your own entries' }

  db.delete(recipeCook).where(eq(recipeCook.id, id)).run()
  return { recipeId: cook.recipeId }
}
