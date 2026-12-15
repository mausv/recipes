import { saveImage } from '../images'
import { listIngredients } from '../ingredients'
import { parseIngredientLine, type ParsedLine } from './ingredient-line'
import { extractRecipe } from './json-ld'
import { ingredientMatcher } from './match'
import { type FetchDeps, fetchImage, fetchPage } from './safe-fetch'

export type DraftLine = ParsedLine & { ingredient: { id: string; name: string } | null }

export type RecipeDraft = {
  title: string
  description: string
  servings: number | null
  tags: string[]
  steps: string[]
  lines: DraftLine[]
  imageUrl: string | null
}

export type ImportedRecipe = Omit<RecipeDraft, 'imageUrl'> & { coverImageId: string | null }

export async function importDraft(url: string, deps?: FetchDeps) {
  const page = await fetchPage(url, deps)
  if (page.error !== undefined) return { error: page.error }
  const extracted = extractRecipe(page.html, page.url)
  if (extracted.error !== undefined) return { error: extracted.error }

  const { recipe } = extracted
  const matchIngredient = ingredientMatcher(listIngredients())
  const draft: RecipeDraft = {
    title: recipe.title,
    description: [recipe.description, `Source: ${page.url}`].filter(Boolean).join('\n\n'),
    servings: recipe.servings,
    tags: recipe.tags,
    steps: recipe.steps,
    lines: recipe.ingredients.map((text) => {
      const parsed = parseIngredientLine(text)
      const match = matchIngredient(parsed.name)
      return { ...parsed, ingredient: match && { id: match.id, name: match.name } }
    }),
    imageUrl: recipe.imageUrl,
  }
  return { draft }
}

export async function importCoverImage(imageUrl: string | null, deps?: FetchDeps) {
  if (!imageUrl) return null
  const buffer = await fetchImage(imageUrl, deps)
  if (!buffer) return null
  try {
    return (await saveImage(buffer)).id
  } catch {
    return null
  }
}
