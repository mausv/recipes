import fs from 'node:fs'
import { eq } from 'drizzle-orm'
import { describe, expect, it, vi } from 'vitest'
import { pngBuffer, setupTestDb } from '@/test/db'

const { db, schema, insertUser, insertIngredient } = await setupTestDb()
const { imagePath } = await import('@/lib/images')
const { importCoverImage, importDraft } = await import('.')
const { BLOCKED_ADDRESS } = await import('./safe-fetch')
const { NO_RECIPE } = await import('./json-ld')

const user = insertUser()
const flour = insertIngredient(user.id, { name: 'Flour' })
const egg = insertIngredient(user.id, { name: 'Egg' })

const PAGE_URL = 'https://example.com/pancakes'

function recipePage(fields: Record<string, unknown> = {}) {
  const json = JSON.stringify({
    '@type': 'Recipe',
    name: 'Pancakes',
    description: 'Fluffy.',
    recipeYield: '4 servings',
    keywords: 'Breakfast, Sweet',
    recipeIngredient: ['2 cups flour', '2 eggs, beaten', 'a pinch of saffron'],
    recipeInstructions: [{ '@type': 'HowToStep', text: 'Mix.' }, 'Cook.'],
    image: '/pancakes.png',
    ...fields,
  })
  return `<html><script type="application/ld+json">${json}</script></html>`
}

function deps(routes: Record<string, () => Response>) {
  return {
    fetch: vi.fn(async (url: string) => routes[url]?.() ?? new Response('', { status: 404 })),
    lookup: vi.fn(async () => ['93.184.216.34']),
  }
}

function htmlResponse(body: string) {
  return () => new Response(body, { headers: { 'content-type': 'text/html' } })
}

async function draftFrom(html: string) {
  const result = await importDraft(PAGE_URL, deps({ [PAGE_URL]: htmlResponse(html) }))
  if (result.error !== undefined) throw new Error(result.error)
  return result.draft
}

describe('importDraft', () => {
  it('reads the recipe fields', async () => {
    expect(await draftFrom(recipePage())).toMatchObject({
      title: 'Pancakes',
      servings: 4,
      tags: ['breakfast', 'sweet'],
      steps: ['Mix.', 'Cook.'],
    })
  })

  it('appends the source link to the description', async () => {
    expect((await draftFrom(recipePage())).description).toBe(`Fluffy.\n\nSource: ${PAGE_URL}`)
  })

  it('uses the source link alone when the page has no description', async () => {
    expect((await draftFrom(recipePage({ description: undefined }))).description).toBe(
      `Source: ${PAGE_URL}`
    )
  })

  it('links the page the recipe was found on after redirects', async () => {
    const final = 'https://example.com/recipes/pancakes'
    const result = await importDraft(
      PAGE_URL,
      deps({
        [PAGE_URL]: () => new Response(null, { status: 301, headers: { location: final } }),
        [final]: htmlResponse(recipePage()),
      })
    )
    expect(result.draft?.description).toBe(`Fluffy.\n\nSource: ${final}`)
  })

  it('resolves the image against the page', async () => {
    expect((await draftFrom(recipePage())).imageUrl).toBe('https://example.com/pancakes.png')
  })

  it('parses each ingredient line', async () => {
    const [line] = (await draftFrom(recipePage())).lines
    expect(line).toMatchObject({
      original: '2 cups flour',
      quantity: 2,
      unit: 'cup',
      name: 'flour',
    })
  })

  it('suggests the matching library ingredient', async () => {
    const lines = (await draftFrom(recipePage())).lines
    expect(lines.slice(0, 2).map((l) => l.ingredient)).toEqual([
      { id: flour.id, name: 'Flour' },
      { id: egg.id, name: 'Egg' },
    ])
  })

  it('leaves a line without a library match unmatched', async () => {
    const lines = (await draftFrom(recipePage())).lines
    expect(lines[2]).toMatchObject({ original: 'a pinch of saffron', ingredient: null })
  })

  it('does not add ingredients to the library', async () => {
    const before = db.select().from(schema.ingredient).all().length
    await draftFrom(recipePage())
    expect(db.select().from(schema.ingredient).all()).toHaveLength(before)
  })

  it('does not save a recipe', async () => {
    await draftFrom(recipePage())
    expect(db.select().from(schema.recipe).all()).toEqual([])
  })

  it('returns the fetch error for a blocked address', async () => {
    expect(await importDraft('http://127.0.0.1/', deps({}))).toEqual({ error: BLOCKED_ADDRESS })
  })

  it('returns an error when the page has no recipe', async () => {
    const result = await importDraft(PAGE_URL, deps({ [PAGE_URL]: htmlResponse('<p>Hi</p>') }))
    expect(result).toEqual({ error: NO_RECIPE })
  })
})

describe('importCoverImage', () => {
  const IMAGE_URL = 'https://example.com/pancakes.png'

  async function pngResponse() {
    const png = new Uint8Array(await pngBuffer())
    return () => new Response(png, { headers: { 'content-type': 'image/png' } })
  }

  function findImage(id: string) {
    return db.select().from(schema.image).where(eq(schema.image.id, id)).get()
  }

  it('stores the downloaded image and returns its id', async () => {
    const id = await importCoverImage(IMAGE_URL, deps({ [IMAGE_URL]: await pngResponse() }))
    expect(id && fs.existsSync(imagePath(id))).toBe(true)
  })

  it('leaves the image unattached so orphan cleanup removes abandoned imports', async () => {
    const id = await importCoverImage(IMAGE_URL, deps({ [IMAGE_URL]: await pngResponse() }))
    expect(id && findImage(id)?.recipeId).toBeNull()
  })

  it('returns null without an image URL', async () => {
    const fetchDeps = deps({})
    expect(await importCoverImage(null, fetchDeps)).toBeNull()
    expect(fetchDeps.fetch).not.toHaveBeenCalled()
  })

  it('returns null when the download fails', async () => {
    expect(await importCoverImage(IMAGE_URL, deps({}))).toBeNull()
  })

  it('returns null and stores nothing when the bytes are not an image', async () => {
    const before = db.select().from(schema.image).all().length
    const fake = () => new Response('not a png', { headers: { 'content-type': 'image/png' } })
    expect(await importCoverImage(IMAGE_URL, deps({ [IMAGE_URL]: fake }))).toBeNull()
    expect(db.select().from(schema.image).all()).toHaveLength(before)
  })
})
