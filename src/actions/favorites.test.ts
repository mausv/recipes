import { revalidatePath } from 'next/cache'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { isFavorite } from '@/lib/favorites'
import { requireUser } from '@/lib/session'
import { setupTestDb } from '@/test/db'

vi.mock('next/cache', () => ({ revalidatePath: vi.fn() }))
vi.mock('@/lib/session', () => ({ requireUser: vi.fn() }))

const { db, schema, insertUser, insertRecipe } = await setupTestDb()
const { setFavorite } = await import('./favorites')

const ana = insertUser()
const porridge = insertRecipe(ana.id)

beforeEach(() => {
  vi.clearAllMocks()
  vi.mocked(requireUser).mockResolvedValue(ana)
  db.delete(schema.recipeFavorite).run()
})

describe('setFavorite', () => {
  it('favorites the recipe for the signed-in user', async () => {
    expect(await setFavorite(porridge.id, true)).toEqual({})
    expect(isFavorite(ana.id, porridge.id)).toBe(true)
  })

  it('removes the favorite', async () => {
    await setFavorite(porridge.id, true)
    expect(await setFavorite(porridge.id, false)).toEqual({})
    expect(isFavorite(ana.id, porridge.id)).toBe(false)
  })

  it('refuses a recipe the user cannot see', async () => {
    const outsider = insertUser()
    vi.mocked(requireUser).mockResolvedValue(outsider)
    expect(await setFavorite(porridge.id, true)).toEqual({ error: 'Recipe not found' })
    expect(isFavorite(outsider.id, porridge.id)).toBe(false)
  })

  it('revalidates the list and the recipe page', async () => {
    await setFavorite(porridge.id, true)
    expect(revalidatePath).toHaveBeenCalledWith('/')
    expect(revalidatePath).toHaveBeenCalledWith(`/recipes/${porridge.id}`)
  })

  it('does not revalidate after an error', async () => {
    await setFavorite('missing', true)
    expect(revalidatePath).not.toHaveBeenCalled()
  })

  it('refuses to run without a signed-in user', async () => {
    vi.mocked(requireUser).mockRejectedValue(new Error('NEXT_REDIRECT'))
    await expect(setFavorite(porridge.id, true)).rejects.toThrow()
    expect(isFavorite(ana.id, porridge.id)).toBe(false)
  })
})
