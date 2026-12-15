import { listIngredients } from '@/lib/ingredients'
import { requireUser } from '@/lib/session'
import { RecipeForm } from '../recipe-form'

export default async function NewRecipePage() {
  await requireUser()
  return <RecipeForm library={listIngredients()} />
}
