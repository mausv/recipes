import { eq } from 'drizzle-orm'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { requireUser } from '@/lib/session'
import { pngBuffer, setupTestDb } from '@/test/db'

vi.mock('next/cache', () => ({ revalidatePath: vi.fn() }))
vi.mock('@/lib/session', () => ({ requireUser: vi.fn() }))

const { db, schema, insertUser, insertIngredient } = await setupTestDb()
const { saveImage } = await import('@/lib/images')
const { createRecipe } = await import('./recipes')
const { importRecipeFromUrl } = await import('./recipe-import')

const user = insertUser()
const flour = insertIngredient(user.id, { name: 'Flour' })

const PAGE_URL = 'http://93.184.216.34/pancakes'
const IMAGE_URL = 'http://93.184.216.34/pancakes.png'

function recipePage(fields: Record<string, unknown> = {}) {
  const json = JSON.stringify({
    '@type': 'Recipe',
    name: 'Pancakes',
    recipeYield: 4,
    recipeIngredient: ['2 cups flour', '1 pinch saffron'],
    recipeInstructions: 'Mix.\nCook.',
    image: IMAGE_URL,
    ...fields,
  })
  return `<html><script type="application/ld+json">${json}</script></html>`
}

let fetch: ReturnType<typeof stubRoutes>

function stubRoutes(routes: Record<string, () => Response | Promise<Response>>) {
  const stub = vi.fn(async (url: string) => routes[url]?.() ?? new Response('', { status: 404 }))
  vi.stubGlobal('fetch', stub)
  return stub
}

function html(body: string) {
  return () => new Response(body, { headers: { 'content-type': 'text/html' } })
}

async function png() {
  return new Response(new Uint8Array(await pngBuffer()), {
    headers: { 'content-type': 'image/png' },
  })
}

beforeEach(() => {
  vi.clearAllMocks()
  vi.mocked(requireUser).mockResolvedValue(user)
  fetch = stubRoutes({ [PAGE_URL]: html(recipePage()), [IMAGE_URL]: png })
})

afterEach(() => {
  vi.unstubAllGlobals()
})

async function imported(url = PAGE_URL) {
  const result = await importRecipeFromUrl(url)
  if (result.error !== undefined) throw new Error(result.error)
  return result.draft
}

function findImage(id: string) {
  return db.select().from(schema.image).where(eq(schema.image.id, id)).get()
}

describe('importRecipeFromUrl', () => {
  it('returns the draft read from the page', async () => {
    expect(await imported()).toMatchObject({
      title: 'Pancakes',
      description: `Source: ${PAGE_URL}`,
      servings: 4,
      steps: ['Mix.', 'Cook.'],
    })
  })

  it('returns the parsed lines with their suggested ingredients', async () => {
    expect((await imported()).lines).toEqual([
      {
        original: '2 cups flour',
        quantity: 2,
        unit: 'cup',
        name: 'flour',
        ingredient: { id: flour.id, name: 'Flour' },
      },
      {
        original: '1 pinch saffron',
        quantity: 1,
        unit: null,
        name: 'pinch saffron',
        ingredient: null,
      },
    ])
  })

  it('downloads the cover image as an unattached image', async () => {
    const { coverImageId } = await imported()
    expect(coverImageId && findImage(coverImageId)?.recipeId).toBeNull()
  })

  it('does not return the image URL', async () => {
    expect(await imported()).not.toHaveProperty('imageUrl')
  })

  it('imports without a cover when the image download fails', async () => {
    stubRoutes({ [PAGE_URL]: html(recipePage()) })
    expect(await imported()).toMatchObject({ title: 'Pancakes', coverImageId: null })
  })

  it('imports without a cover when the page has no image', async () => {
    stubRoutes({ [PAGE_URL]: html(recipePage({ image: undefined })) })
    expect((await imported()).coverImageId).toBeNull()
  })

  it('does not download an image from a private address', async () => {
    const privateImage = 'http://10.0.0.2/cover.png'
    fetch = stubRoutes({
      [PAGE_URL]: html(recipePage({ image: privateImage })),
      [privateImage]: png,
    })
    expect((await imported()).coverImageId).toBeNull()
    expect(fetch).toHaveBeenCalledTimes(1)
  })

  it('saves no recipe', async () => {
    const before = db.select().from(schema.recipe).all().length
    await imported()
    expect(db.select().from(schema.recipe).all()).toHaveLength(before)
  })

  it('lets the draft cover be saved with the recipe', async () => {
    const { coverImageId } = await imported()
    const result = await createRecipe({
      title: 'Pancakes',
      description: null,
      servings: 4,
      cookedWeightGrams: null,
      tags: [],
      coverImageId,
      ingredients: [{ ingredientId: flour.id, quantity: 2, unit: 'cup', groupName: null }],
      steps: [],
    })
    if (result.error !== undefined) throw new Error(result.error)
    expect(coverImageId && findImage(coverImageId)?.recipeId).toBe(result.id)
  })

  it('deletes unattached images older than a day', async () => {
    const stale = (await saveImage(await pngBuffer())).id
    db.update(schema.image)
      .set({ createdAt: new Date(Date.now() - 25 * 60 * 60 * 1000) })
      .where(eq(schema.image.id, stale))
      .run()
    await imported()
    expect(findImage(stale)).toBeUndefined()
  })

  it.each(['not a link', 'ftp://example.com/recipe', ''])(
    'rejects the invalid link %j',
    async (url) => {
      expect(await importRecipeFromUrl(url)).toEqual({ error: 'Enter a valid http or https link' })
      expect(fetch).not.toHaveBeenCalled()
    }
  )

  it('rejects a private address', async () => {
    expect(await importRecipeFromUrl('http://192.168.1.20/recipe')).toEqual({
      error: 'Links to private or local addresses are not allowed',
    })
    expect(fetch).not.toHaveBeenCalled()
  })

  it('reports a page that cannot be loaded', async () => {
    stubRoutes({})
    expect(await importRecipeFromUrl(PAGE_URL)).toEqual({ error: 'Could not load that page' })
  })

  it('reports a link that is not a web page', async () => {
    stubRoutes({ [PAGE_URL]: () => Response.json({}) })
    expect(await importRecipeFromUrl(PAGE_URL)).toEqual({ error: 'That link is not a web page' })
  })

  it('reports a page without recipe data', async () => {
    stubRoutes({ [PAGE_URL]: html('<p>Just a blog post</p>') })
    expect(await importRecipeFromUrl(PAGE_URL)).toEqual({
      error: 'No recipe found on that page',
    })
  })

  it('refuses to run without a signed-in user', async () => {
    vi.mocked(requireUser).mockRejectedValue(new Error('NEXT_REDIRECT'))
    await expect(importRecipeFromUrl(PAGE_URL)).rejects.toThrow('NEXT_REDIRECT')
    expect(fetch).not.toHaveBeenCalled()
  })
})
