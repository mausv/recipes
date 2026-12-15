import { io } from 'next/cache'
import { listIngredients } from '@/lib/ingredients'
import { ImportRecipe } from './import-recipe'

export default async function ImportRecipePage() {
  await io()
  return <ImportRecipe library={listIngredients()} />
}
