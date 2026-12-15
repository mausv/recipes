import fs from 'node:fs'
import { and, asc, eq, inArray, isNull } from 'drizzle-orm'
import sharp from 'sharp'
import { db } from '@/db'
import {
  image,
  ingredient,
  ingredientUnit,
  recipe,
  recipeComment,
  recipeCook,
  recipeFavorite,
  recipeIngredient,
  recipeNote,
  recipeStep,
} from '@/db/schema'
import { imagePath } from '@/lib/images'
import { type ExportDoc, exportSchema, type ImportMode } from '@/lib/validation/transfer'

export class ImportError extends Error {}

export function parseExport(json: unknown) {
  const parsed = exportSchema.safeParse(json)
  if (parsed.success) return { doc: parsed.data }
  const [issue] = parsed.error.issues
  if (issue.path[0] === 'version') return { error: issue.message }
  const at = issue.path.length ? ` at ${issue.path.join('.')}` : ''
  return { error: `Invalid export file: ${issue.message}${at}` }
}

export async function buildExport({
  userId,
  recipeIds,
  includeImages,
}: {
  userId: string
  recipeIds?: string[]
  includeImages: boolean
}): Promise<ExportDoc> {
  const recipes = await db.query.recipe.findMany({
    where: and(eq(recipe.createdById, userId), recipeIds && inArray(recipe.id, recipeIds)),
    columns: { createdById: false, createdAt: false, updatedAt: false },
    orderBy: [asc(recipe.title), asc(recipe.id)],
    with: {
      ingredients: {
        columns: { id: false, recipeId: false },
        orderBy: asc(recipeIngredient.position),
      },
      steps: { columns: { id: false, recipeId: false }, orderBy: asc(recipeStep.position) },
      comments: {
        orderBy: asc(recipeComment.createdAt),
        with: { user: { columns: { name: true } } },
      },
      notes: {
        where: eq(recipeNote.userId, userId),
        with: { user: { columns: { name: true } } },
      },
      favorites: { where: eq(recipeFavorite.userId, userId), columns: { id: true } },
      cooks: {
        where: eq(recipeCook.userId, userId),
        columns: { cookedOn: true, rating: true, note: true, createdAt: true },
        orderBy: [asc(recipeCook.cookedOn), asc(recipeCook.createdAt)],
      },
    },
  })

  const usedIngredientIds = [
    ...new Set(recipes.flatMap((r) => r.ingredients.map((l) => l.ingredientId))),
  ]
  const ingredients = await db.query.ingredient.findMany({
    where: recipeIds && inArray(ingredient.id, usedIngredientIds),
    columns: { createdById: false, createdAt: false, updatedAt: false },
    orderBy: asc(ingredient.name),
    with: { units: { columns: { name: true, grams: true }, orderBy: asc(ingredientUnit.name) } },
  })

  const imageIds = recipes
    .flatMap((r) => [r.coverImageId, ...r.steps.map((s) => s.imageId)])
    .filter((id) => id !== null)
  const images = includeImages
    ? await Promise.all(
        db
          .select({ id: image.id, width: image.width, height: image.height })
          .from(image)
          .where(
            and(
              inArray(image.id, imageIds),
              inArray(
                image.recipeId,
                recipes.map((r) => r.id)
              )
            )
          )
          .all()
          .map(async (row) => ({
            ...row,
            data: (await fs.promises.readFile(imagePath(row.id))).toString('base64'),
          }))
      )
    : undefined

  return {
    version: 1,
    exportedAt: new Date().toISOString(),
    ingredients,
    recipes: recipes.map(({ favorites, ...r }) => ({
      ...r,
      favorite: favorites.length > 0,
      cooks: r.cooks.map((c) => ({ ...c, createdAt: c.createdAt.toISOString() })),
      comments: r.comments.map((c) => ({
        authorName: c.user.name,
        text: c.text,
        createdAt: c.createdAt.toISOString(),
      })),
      notes: r.notes.map((n) => ({
        authorName: n.user.name,
        text: n.text,
        updatedAt: n.updatedAt.toISOString(),
      })),
    })),
    images,
  }
}

async function decodeImages(images: ExportDoc['images'] = []) {
  return Promise.all(
    images.map(async ({ id, data }) => {
      const buffer = Buffer.from(data, 'base64')
      const meta = await sharp(buffer)
        .metadata()
        .catch(() => null)
      if (meta?.format !== 'webp') throw new ImportError(`Image ${id} is not a valid WebP image`)
      return { id, buffer, width: meta.width, height: meta.height }
    })
  )
}

function nameKey({ name, brand }: { name: string; brand: string | null }) {
  return `${name.trim().toLowerCase()}\n${(brand ?? '').trim().toLowerCase()}`
}

export async function applyImport(
  doc: ExportDoc,
  { userId, mode }: { userId: string; mode: ImportMode }
) {
  const images = await decodeImages(doc.images)

  const { counts, removedImageIds } = db.transaction((tx) => {
    const removedImageIds: string[] = []
    if (mode === 'replace') {
      const owned = tx
        .select({ id: recipe.id })
        .from(recipe)
        .where(eq(recipe.createdById, userId))
        .all()
        .map((row) => row.id)
      if (owned.length) {
        removedImageIds.push(
          ...tx
            .select({ id: image.id })
            .from(image)
            .where(inArray(image.recipeId, owned))
            .all()
            .map((row) => row.id)
        )
        tx.delete(recipe).where(inArray(recipe.id, owned)).run()
      }
    }

    const library = tx
      .select({ id: ingredient.id, name: ingredient.name, brand: ingredient.brand })
      .from(ingredient)
      .all()
    const knownIds = new Set(library.map((i) => i.id))
    const idsByName = new Map(library.map((i) => [nameKey(i), i.id]))
    const ingredientIds = new Map<string, string>()
    let addedIngredients = 0

    for (const { units, ...values } of doc.ingredients) {
      let id = knownIds.has(values.id) ? values.id : idsByName.get(nameKey(values))
      if (!id) {
        id = values.id
        tx.insert(ingredient)
          .values({ ...values, createdById: userId })
          .run()
        knownIds.add(id)
        idsByName.set(nameKey(values), id)
        addedIngredients++
      }
      if (units.length) {
        tx.insert(ingredientUnit)
          .values(units.map((u) => ({ ...u, ingredientId: id })))
          .onConflictDoNothing()
          .run()
      }
      ingredientIds.set(values.id, id)
    }

    const imageOwners = new Map(
      tx
        .select({ id: image.id, recipeId: image.recipeId })
        .from(image)
        .all()
        .map((row) => [row.id, row.recipeId])
    )
    const newImages = images.filter((img) => !imageOwners.has(img.id))
    if (newImages.length) {
      tx.insert(image)
        .values(newImages.map(({ id, width, height }) => ({ id, width, height })))
        .run()
      for (const img of newImages) imageOwners.set(img.id, null)
    }

    for (const entry of doc.recipes) {
      const { ingredients: lines, steps, comments, notes, favorite, cooks, ...fields } = entry
      const existing = tx
        .select({ createdById: recipe.createdById })
        .from(recipe)
        .where(eq(recipe.id, entry.id))
        .get()
      const id = existing && existing.createdById !== userId ? crypto.randomUUID() : entry.id
      const imageRef = (ref: string | null) => {
        const owner = ref ? imageOwners.get(ref) : undefined
        return ref && (owner === null || owner === id) ? ref : null
      }
      const values = { ...fields, id, coverImageId: imageRef(fields.coverImageId) }
      if (existing && id === entry.id) {
        tx.update(recipe).set(values).where(eq(recipe.id, id)).run()
        tx.delete(recipeIngredient).where(eq(recipeIngredient.recipeId, id)).run()
        tx.delete(recipeStep).where(eq(recipeStep.recipeId, id)).run()
      } else {
        tx.insert(recipe)
          .values({ ...values, createdById: userId })
          .run()
      }

      if (lines.length) {
        tx.insert(recipeIngredient)
          .values(
            lines.map((line) => {
              const ingredientId =
                ingredientIds.get(line.ingredientId) ??
                (knownIds.has(line.ingredientId) ? line.ingredientId : undefined)
              if (!ingredientId) {
                throw new ImportError(`"${fields.title}" uses an ingredient missing from the file`)
              }
              return { ...line, ingredientId, recipeId: id }
            })
          )
          .run()
      }
      const stepRows = steps.map((s) => ({ ...s, imageId: imageRef(s.imageId), recipeId: id }))
      if (stepRows.length) tx.insert(recipeStep).values(stepRows).run()

      const referenced = [values.coverImageId, ...stepRows.map((s) => s.imageId)].filter(
        (ref) => ref !== null
      )
      if (referenced.length) {
        tx.update(image)
          .set({ recipeId: id })
          .where(and(inArray(image.id, referenced), isNull(image.recipeId)))
          .run()
        for (const ref of referenced) imageOwners.set(ref, id)
      }
      const unused = tx
        .select({ id: image.id })
        .from(image)
        .where(eq(image.recipeId, id))
        .all()
        .map((row) => row.id)
        .filter((imageId) => !referenced.includes(imageId))
      if (unused.length) {
        tx.delete(image).where(inArray(image.id, unused)).run()
        for (const ref of unused) imageOwners.delete(ref)
        removedImageIds.push(...unused)
      }

      const seen = new Set(
        tx
          .select({ text: recipeComment.text, createdAt: recipeComment.createdAt })
          .from(recipeComment)
          .where(eq(recipeComment.recipeId, id))
          .all()
          .map((c) => `${c.createdAt.getTime()}\n${c.text}`)
      )
      const newComments = comments
        .map((c) => ({ text: c.text, createdAt: new Date(c.createdAt) }))
        .filter((c) => !seen.has(`${c.createdAt.getTime()}\n${c.text}`))
      if (newComments.length) {
        tx.insert(recipeComment)
          .values(newComments.map((c) => ({ ...c, recipeId: id, userId })))
          .run()
      }

      if (notes.length) {
        const text = notes.map((n) => n.text).join('\n\n')
        const updatedAt = new Date(Math.max(...notes.map((n) => Date.parse(n.updatedAt))))
        const current = tx
          .select({ updatedAt: recipeNote.updatedAt })
          .from(recipeNote)
          .where(and(eq(recipeNote.recipeId, id), eq(recipeNote.userId, userId)))
          .get()
        if (!current || current.updatedAt < updatedAt) {
          tx.insert(recipeNote)
            .values({ recipeId: id, userId, text, updatedAt })
            .onConflictDoUpdate({
              target: [recipeNote.recipeId, recipeNote.userId],
              set: { text, updatedAt },
            })
            .run()
        }
      }

      if (favorite) {
        tx.insert(recipeFavorite).values({ recipeId: id, userId }).onConflictDoNothing().run()
      } else if (favorite === false) {
        tx.delete(recipeFavorite)
          .where(and(eq(recipeFavorite.recipeId, id), eq(recipeFavorite.userId, userId)))
          .run()
      }

      const logged = new Set(
        tx
          .select({ cookedOn: recipeCook.cookedOn, createdAt: recipeCook.createdAt })
          .from(recipeCook)
          .where(and(eq(recipeCook.recipeId, id), eq(recipeCook.userId, userId)))
          .all()
          .map((c) => `${c.cookedOn}\n${c.createdAt.getTime()}`)
      )
      const newCooks = cooks
        .map((c) => ({ ...c, createdAt: new Date(c.createdAt) }))
        .filter((c) => !logged.has(`${c.cookedOn}\n${c.createdAt.getTime()}`))
      if (newCooks.length) {
        tx.insert(recipeCook)
          .values(newCooks.map((c) => ({ ...c, recipeId: id, userId })))
          .run()
      }
    }

    return {
      removedImageIds,
      counts: {
        ingredients: addedIngredients,
        recipes: doc.recipes.length,
        images: newImages.length,
      },
    }
  })

  await Promise.all(removedImageIds.map((id) => fs.promises.rm(imagePath(id), { force: true })))
  await Promise.all(
    images
      .filter((img) => !fs.existsSync(imagePath(img.id)))
      .map((img) => fs.promises.writeFile(imagePath(img.id), img.buffer))
  )
  return counts
}

export async function importExport(json: unknown, options: { userId: string; mode: ImportMode }) {
  const parsed = parseExport(json)
  if (parsed.error !== undefined) return { error: parsed.error }
  try {
    return await applyImport(parsed.doc, options)
  } catch (error) {
    if (error instanceof ImportError) return { error: error.message }
    throw error
  }
}
