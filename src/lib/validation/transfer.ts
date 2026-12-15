import { z } from 'zod'
import { cookSchema } from './cook'
import { focusSchema, recipeIngredientSchema, recipeSchema, recipeStepSchema } from './recipe'

const id = z.string().min(1)
const amount = z.number().min(0)
const imageId = z.uuid('Invalid image id')
const focus = focusSchema.default(50)

const exportIngredientSchema = z.object({
  id,
  name: z.string().trim().min(1),
  brand: z.string().nullable(),
  category: z.string().nullable().default(null),
  kcal: amount,
  protein: amount,
  carbs: amount,
  fat: amount,
  fiber: amount.nullable(),
  density: z.number().positive(),
  source: z.enum(['manual', 'off', 'usda']),
  sourceId: z.string().nullable(),
  units: z.array(z.object({ name: z.string().min(1), grams: z.number().positive() })),
})

const exportRecipeSchema = z.object({
  id,
  title: recipeSchema.shape.title,
  description: recipeSchema.shape.description,
  servings: z.int().positive(),
  cookedWeightGrams: z.number().positive().nullable(),
  tags: recipeSchema.shape.tags,
  coverImageId: imageId.nullable(),
  coverFocusX: focus,
  coverFocusY: focus,
  ingredients: z.array(
    z.object({
      ingredientId: id,
      quantity: z.number().positive(),
      unit: z.string().min(1),
      grams: amount,
      groupName: recipeIngredientSchema.shape.groupName,
      position: z.int().min(0),
    })
  ),
  steps: z.array(
    z.object({
      text: recipeStepSchema.shape.text,
      imageId: imageId.nullable(),
      imageFocusX: focus,
      imageFocusY: focus,
      position: z.int().min(0),
    })
  ),
  comments: z.array(
    z.object({ authorName: z.string(), text: z.string().min(1), createdAt: z.iso.datetime() })
  ),
  notes: z.array(
    z.object({ authorName: z.string(), text: z.string().min(1), updatedAt: z.iso.datetime() })
  ),
  favorite: z.boolean().optional(),
  cooks: z
    .array(
      z.object({
        cookedOn: cookSchema.shape.cookedOn,
        rating: z.int().min(1).max(5).nullable(),
        note: cookSchema.shape.note,
        createdAt: z.iso.datetime(),
      })
    )
    .default([]),
})

const exportImageSchema = z.object({
  id: imageId,
  width: z.int().positive(),
  height: z.int().positive(),
  data: z.base64(),
})

export const exportSchema = z.object({
  version: z.literal(1, { error: 'Unsupported export version, expected version 1' }),
  exportedAt: z.iso.datetime(),
  ingredients: z.array(exportIngredientSchema),
  recipes: z.array(exportRecipeSchema),
  images: z.array(exportImageSchema).optional(),
})

export const importModeSchema = z.enum(['merge', 'replace'], { error: 'Choose merge or replace' })

export type ExportDoc = z.infer<typeof exportSchema>
export type ImportMode = z.infer<typeof importModeSchema>
