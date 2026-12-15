import { beforeEach, describe, expect, it, vi } from 'vitest'
import { requireUser } from '@/lib/session'
import { setupTestDb } from '@/test/db'

vi.mock('@/lib/session', () => ({ requireUser: vi.fn() }))

await setupTestDb()

const params = { params: Promise.resolve({ id: 'any' }), searchParams: Promise.resolve({}) }

const pages = {
  '/ingredients': () => import('./ingredients/page'),
  '/ingredients/[id]': () => import('./ingredients/[id]/page'),
  '/ingredients/new': () => import('./ingredients/new/page'),
  '/recipes/new': () => import('./recipes/new/page'),
  '/recipes/import': () => import('./recipes/import/page'),
  '/oauth/consent': () => import('./oauth/consent/page'),
}

beforeEach(() => {
  vi.mocked(requireUser).mockReset()
  vi.mocked(requireUser).mockRejectedValue(new Error('NEXT_REDIRECT'))
})

describe('pages that rely on the layout for the session', () => {
  it.each(Object.entries(pages))('%s checks the session itself', async (_path, load) => {
    const { default: Page } = await load()
    await expect(Page(params)).rejects.toThrow('NEXT_REDIRECT')
    expect(requireUser).toHaveBeenCalledOnce()
  })
})
