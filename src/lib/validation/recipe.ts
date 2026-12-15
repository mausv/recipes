import { z } from 'zod'

export const RECIPE_LIMITS = {
  title: 200,
  description: 10_000,
  step: 5_000,
  tag: 100,
  groupName: 100,
  ingredients: 300,
  steps: 200,
  tags: 50,
}

function optionalText(max: number, message: string) {
  return z
    .string()
    .trim()
    .max(max, message)
    .nullable()
    .transform((v) => v || null)
}

export const focusSchema = z
  .int('Focus must be a whole number')
  .min(0, 'Focus must be between 0 and 100')
  .max(100, 'Focus must be between 0 and 100')

export const recipeIngredientSchema = z.object({
  ingredientId: z.string().min(1, 'Pick an ingredient for every line'),
  quantity: z.number('Quantity must be a number').positive('Quantity must be > 0'),
  unit: z.string().min(1, 'Pick a unit for every line'),
  groupName: optionalText(RECIPE_LIMITS.groupName, 'Group names must be 100 characters or less'),
})

export const recipeStepSchema = z.object({
  text: z
    .string()
    .trim()
    .min(1, 'Steps cannot be empty')
    .max(RECIPE_LIMITS.step, 'Steps must be 5,000 characters or less'),
  imageId: z.string().nullable(),
  imageFocusX: focusSchema.optional(),
  imageFocusY: focusSchema.optional(),
})

export const recipeSchema = z.object({
  title: z
    .string()
    .trim()
    .min(1, 'Title is required')
    .max(RECIPE_LIMITS.title, 'Title must be 200 characters or less'),
  description: optionalText(
    RECIPE_LIMITS.description,
    'Description must be 10,000 characters or less'
  ),
  servings: z.int('Servings must be a whole number').positive('Servings must be at least 1'),
  cookedWeightGrams: z
    .number('Cooked weight must be a number')
    .positive('Cooked weight must be > 0')
    .nullable(),
  tags: z
    .array(
      z.string().trim().toLowerCase().max(RECIPE_LIMITS.tag, 'Tags must be 100 characters or less')
    )
    .max(RECIPE_LIMITS.tags, 'A recipe can have up to 50 tags')
    .transform((tags) => [...new Set(tags.filter(Boolean))]),
  coverImageId: z.string().nullable(),
  coverFocusX: focusSchema.optional(),
  coverFocusY: focusSchema.optional(),
  ingredients: z
    .array(recipeIngredientSchema)
    .max(RECIPE_LIMITS.ingredients, 'A recipe can have up to 300 ingredients'),
  steps: z.array(recipeStepSchema).max(RECIPE_LIMITS.steps, 'A recipe can have up to 200 steps'),
})

export type RecipeInput = z.input<typeof recipeSchema>
export type RecipeData = z.output<typeof recipeSchema>
