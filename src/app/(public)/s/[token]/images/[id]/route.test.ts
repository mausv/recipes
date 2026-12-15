import fs from 'node:fs'
import { NextRequest } from 'next/server'
import { describe, expect, it } from 'vitest'
import { pngBuffer, setupTestDb } from '@/test/db'

const { insertUser, insertRecipe } = await setupTestDb()
const { imagePath, saveImage } = await import('@/lib/images')
const { createPublicLink, revokePublicLink } = await import('@/lib/public-links')
const { GET } = await import('./route')

const owner = insertUser()

function get(token: string, id: string) {
  return GET(new NextRequest(`http://localhost/s/${token}/images/${id}`), {
    params: Promise.resolve({ token, id }),
  })
}

async function linkedImage() {
  const recipe = insertRecipe(owner.id)
  const saved = await saveImage(await pngBuffer(), recipe.id)
  const link = createPublicLink(recipe.id, owner.id)
  if (link.error !== undefined) throw new Error(link.error)
  return { recipe, image: saved, token: link.token }
}

describe('GET /s/[token]/images/[id]', () => {
  it('returns the image bytes without a session', async () => {
    const { image, token } = await linkedImage()
    const res = await get(token, image.id)
    expect(res.status).toBe(200)
    expect(Buffer.from(await res.arrayBuffer())).toEqual(fs.readFileSync(imagePath(image.id)))
  })

  it('serves the image as webp', async () => {
    const { image, token } = await linkedImage()
    expect((await get(token, image.id)).headers.get('content-type')).toBe('image/webp')
  })

  it('lets only the browser cache the image, briefly', async () => {
    const { image, token } = await linkedImage()
    expect((await get(token, image.id)).headers.get('cache-control')).toBe('private, max-age=300')
  })

  it('returns 404 for an image of another recipe', async () => {
    const { token } = await linkedImage()
    const other = await saveImage(await pngBuffer(), insertRecipe(owner.id).id)
    expect((await get(token, other.id)).status).toBe(404)
  })

  it('returns 404 for an image of another linked recipe', async () => {
    const { token } = await linkedImage()
    const { image } = await linkedImage()
    expect((await get(token, image.id)).status).toBe(404)
  })

  it('returns 404 once the link is revoked', async () => {
    const { recipe, image, token } = await linkedImage()
    revokePublicLink(recipe.id, owner.id)
    expect((await get(token, image.id)).status).toBe(404)
  })

  it('returns 404 for an unknown token', async () => {
    const { image } = await linkedImage()
    expect((await get('unknown', image.id)).status).toBe(404)
  })

  it('returns 404 when the row exists but the file is missing', async () => {
    const { image, token } = await linkedImage()
    fs.rmSync(imagePath(image.id))
    expect((await get(token, image.id)).status).toBe(404)
  })

  it('does not resolve ids that point outside the images folder', async () => {
    const { token } = await linkedImage()
    expect((await get(token, '../recipes.db')).status).toBe(404)
  })
})
