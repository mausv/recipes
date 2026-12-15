import { listIngredients } from '@/lib/ingredients'
import { requireUser } from '@/lib/session'
import { ImportRecipe } from './import-recipe'

export default async function ImportRecipePage() {
  await requireUser()
  return <ImportRecipe library={listIngredients()} />
}
