import { and, eq } from 'drizzle-orm'
import { db } from '@/db'
import { recipeFavorite } from '@/db/schema'
import { canViewRecipe } from './access'

export function isFavorite(userId: string, recipeId: string) {
  return Boolean(
    db
      .select({ id: recipeFavorite.id })
      .from(recipeFavorite)
      .where(and(eq(recipeFavorite.userId, userId), eq(recipeFavorite.recipeId, recipeId)))
      .get()
  )
}

export function setFavorite(userId: string, recipeId: string, favorite: boolean) {
  if (!favorite) {
    db.delete(recipeFavorite)
      .where(and(eq(recipeFavorite.userId, userId), eq(recipeFavorite.recipeId, recipeId)))
      .run()
    return {}
  }
  if (!canViewRecipe(userId, recipeId)) return { error: 'Recipe not found' }
  db.insert(recipeFavorite).values({ userId, recipeId }).onConflictDoNothing().run()
  return {}
}
