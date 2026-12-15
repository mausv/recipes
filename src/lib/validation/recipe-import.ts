import { z } from 'zod'

export const importUrlSchema = z
  .string()
  .trim()
  .pipe(z.url({ protocol: /^https?$/, error: 'Enter a valid http or https link' }))
