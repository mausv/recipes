import { z } from 'zod'
import { dateSchema } from './meal-plan'

const DAY_MS = 24 * 60 * 60 * 1000

function notAfterTomorrow(date: string) {
  return date <= new Date(Date.now() + DAY_MS).toISOString().slice(0, 10)
}

export const cookSchema = z.object({
  recipeId: z.string().min(1),
  cookedOn: dateSchema.refine(notAfterTomorrow, 'The date can’t be in the future'),
  rating: z
    .int('Rating must be a whole number from 1 to 5')
    .min(1, 'Rating must be a whole number from 1 to 5')
    .max(5, 'Rating must be a whole number from 1 to 5')
    .nullable()
    .default(null),
  note: z
    .string()
    .trim()
    .max(200, 'Keep the note to 200 characters')
    .nullable()
    .default(null)
    .transform((note) => note || null),
})

export type CookInput = z.input<typeof cookSchema>
export type CookData = z.output<typeof cookSchema>
