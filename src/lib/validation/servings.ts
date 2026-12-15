import { z } from 'zod'

export const servingsParamsSchema = z.object({
  servings: z.coerce.number().positive().max(999).optional(),
  mode: z.enum(['scale', 'split']).default('scale'),
})
