import { eq } from 'drizzle-orm'
import { revalidatePath } from 'next/cache'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { requireUser } from '@/lib/session'
import { setupTestDb } from '@/test/db'

vi.mock('next/cache', () => ({ revalidatePath: vi.fn() }))
vi.mock('@/lib/session', () => ({ requireUser: vi.fn() }))

const { db, schema, insertUser, insertGroup, insertRecipe, shareInto } = await setupTestDb()
const { logCook, deleteCook } = await import('./cooks')

const ana = insertUser()
const ben = insertUser()
const porridge = insertRecipe(ana.id)
shareInto(porridge.id, insertGroup('Home', [ana.id, ben.id]).id, ana.id)

beforeEach(() => {
  vi.clearAllMocks()
  vi.mocked(requireUser).mockResolvedValue(ana)
})

function findCook(id: string) {
  return db.select().from(schema.recipeCook).where(eq(schema.recipeCook.id, id)).get()
}

async function logged(values: { rating?: number; note?: string } = {}) {
  const result = await logCook({ recipeId: porridge.id, cookedOn: '2026-03-01', ...values })
  if (result.error !== undefined) throw new Error(result.error)
  return result.id
}

describe('logCook', () => {
  it('stores the entry with its rating and trimmed note', async () => {
    const id = await logged({ rating: 4, note: '  More salt  ' })
    expect(findCook(id)).toMatchObject({
      recipeId: porridge.id,
      cookedOn: '2026-03-01',
      rating: 4,
      note: 'More salt',
    })
  })

  it('records the signed-in user as the cook', async () => {
    vi.mocked(requireUser).mockResolvedValue(ben)
    expect(findCook(await logged())?.userId).toBe(ben.id)
  })

  it('rejects an invalid rating', async () => {
    expect(await logCook({ recipeId: porridge.id, cookedOn: '2026-03-01', rating: 9 })).toEqual({
      error: 'Rating must be a whole number from 1 to 5',
    })
  })

  it('rejects an invalid date', async () => {
    expect(await logCook({ recipeId: porridge.id, cookedOn: 'yesterday' })).toEqual({
      error: 'Pick a valid date',
    })
  })

  it('rejects a recipe the user cannot see', async () => {
    vi.mocked(requireUser).mockResolvedValue(insertUser())
    expect(await logCook({ recipeId: porridge.id, cookedOn: '2026-03-01' })).toEqual({
      error: 'Recipe not found',
    })
  })

  it('revalidates the recipe page and the list', async () => {
    await logged()
    expect(revalidatePath).toHaveBeenCalledWith(`/recipes/${porridge.id}`)
    expect(revalidatePath).toHaveBeenCalledWith('/')
  })

  it('refuses to run without a signed-in user', async () => {
    vi.mocked(requireUser).mockRejectedValue(new Error('NEXT_REDIRECT'))
    const before = db.select().from(schema.recipeCook).all().length
    await expect(logCook({ recipeId: porridge.id, cookedOn: '2026-03-01' })).rejects.toThrow()
    expect(db.select().from(schema.recipeCook).all()).toHaveLength(before)
  })
})

describe('deleteCook', () => {
  it('lets the cook delete their entry', async () => {
    const id = await logged()
    expect(await deleteCook(id)).toEqual({})
    expect(findCook(id)).toBeUndefined()
  })

  it('refuses to delete someone else’s entry', async () => {
    const id = await logged()
    vi.mocked(requireUser).mockResolvedValue(ben)
    expect(await deleteCook(id)).toEqual({ error: 'You can only delete your own entries' })
    expect(findCook(id)).toBeDefined()
  })

  it('returns an error for an unknown entry', async () => {
    expect(await deleteCook('missing')).toEqual({ error: 'Cook entry not found' })
  })

  it('revalidates the recipe page and the list', async () => {
    const id = await logged()
    vi.clearAllMocks()
    await deleteCook(id)
    expect(revalidatePath).toHaveBeenCalledWith(`/recipes/${porridge.id}`)
    expect(revalidatePath).toHaveBeenCalledWith('/')
  })

  it('refuses to run without a signed-in user', async () => {
    const id = await logged()
    vi.mocked(requireUser).mockRejectedValue(new Error('NEXT_REDIRECT'))
    await expect(deleteCook(id)).rejects.toThrow()
    expect(findCook(id)).toBeDefined()
  })
})
