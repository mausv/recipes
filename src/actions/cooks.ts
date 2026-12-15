'use server'

import { revalidatePath } from 'next/cache'
import * as cooks from '@/lib/cooks'
import { requireUser } from '@/lib/session'
import { type CookInput, cookSchema } from '@/lib/validation/cook'

export async function logCook(input: CookInput) {
  const user = await requireUser()
  const parsed = cookSchema.safeParse(input)
  if (!parsed.success) return { error: parsed.error.issues[0].message }
  const result = cooks.logCook(user.id, parsed.data)
  if ('error' in result) return { error: result.error }
  revalidatePath('/')
  revalidatePath(`/recipes/${parsed.data.recipeId}`)
  return { id: result.id }
}

export async function deleteCook(id: string) {
  const user = await requireUser()
  const result = cooks.deleteCook(user.id, id)
  if ('error' in result) return { error: result.error }
  revalidatePath('/')
  revalidatePath(`/recipes/${result.recipeId}`)
  return {}
}
