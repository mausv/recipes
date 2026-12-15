'use server'

import { revalidatePath } from 'next/cache'
import * as favorites from '@/lib/favorites'
import { requireUser } from '@/lib/session'

export async function setFavorite(recipeId: string, favorite: boolean) {
  const user = await requireUser()
  const result = favorites.setFavorite(user.id, recipeId, favorite)
  if (result.error === undefined) {
    revalidatePath('/')
    revalidatePath(`/recipes/${recipeId}`)
  }
  return result
}
