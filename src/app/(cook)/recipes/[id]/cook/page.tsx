import { notFound } from 'next/navigation'
import { splitDurations } from '@/lib/durations'
import { getLocale, getT } from '@/lib/i18n-server'
import { getRecipeWithNutrition } from '@/lib/recipes'
import { roundServings, scaledIngredientGroups } from '@/lib/scaling'
import { requireUser } from '@/lib/session'
import { servingsParamsSchema } from '@/lib/validation/servings'
import { CookMode } from './cook-mode'

export default async function CookPage({ params, searchParams }: PageProps<'/recipes/[id]/cook'>) {
  const { id } = await params
  const user = await requireUser()
  const recipe = await getRecipeWithNutrition(id, user.id)
  if (!recipe) notFound()
  const query = servingsParamsSchema.safeParse(await searchParams)
  const servings = query.data?.servings ?? recipe.servings
  const mode = query.data?.mode ?? 'scale'
  const t = await getT()

  return (
    <CookMode
      recipeId={id}
      title={recipe.title}
      servings={
        mode === 'scale'
          ? t.cook.servingsScaled(roundServings(servings))
          : t.cook.servingsSplit(roundServings(servings))
      }
      groups={scaledIngredientGroups(
        recipe.ingredients,
        mode === 'scale' ? servings / recipe.servings : 1,
        await getLocale()
      )}
      steps={recipe.steps.map((step) => ({
        id: step.id,
        text: step.text,
        segments: splitDurations(step.text),
        image: step.image && {
          src: `/api/images/${step.image.id}`,
          width: step.image.width,
          height: step.image.height,
        },
      }))}
    />
  )
}
