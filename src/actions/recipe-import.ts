'use server'

import { deleteOrphanImages } from '@/lib/images'
import { importCoverImage, importDraft } from '@/lib/recipe-import'
import { requireUser } from '@/lib/session'
import { importUrlSchema } from '@/lib/validation/recipe-import'

export async function importRecipeFromUrl(url: string) {
  await requireUser()
  const parsed = importUrlSchema.safeParse(url)
  if (!parsed.success) return { error: parsed.error.issues[0].message }
  const result = await importDraft(parsed.data)
  if (result.error !== undefined) return { error: result.error }

  const { imageUrl, ...draft } = result.draft
  const coverImageId = await importCoverImage(imageUrl)
  await deleteOrphanImages()
  return { draft: { ...draft, coverImageId } }
}
