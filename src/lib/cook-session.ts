import { z } from 'zod'
import { timerSchema } from './timers'

const sessionSchema = z.object({
  step: z.number().int().min(0),
  checked: z.array(z.string()),
  timers: z.array(timerSchema),
})

export type CookSession = z.infer<typeof sessionSchema>

export function cookSessionKey(recipeId: string) {
  return `cook:${recipeId}`
}

function readJson(raw: string): unknown {
  try {
    return JSON.parse(raw)
  } catch {
    return null
  }
}

export function parseCookSession(raw: string | null, stepCount: number): CookSession {
  const parsed = sessionSchema.safeParse(raw === null ? null : readJson(raw))
  if (!parsed.success) return { step: 0, checked: [], timers: [] }
  return { ...parsed.data, step: Math.min(parsed.data.step, stepCount) }
}

export function toggleChecked(session: CookSession, lineId: string): CookSession {
  return {
    ...session,
    checked: session.checked.includes(lineId)
      ? session.checked.filter((id) => id !== lineId)
      : [...session.checked, lineId],
  }
}

export function moveStep(session: CookSession, by: 1 | -1, stepCount: number): CookSession {
  return { ...session, step: Math.min(stepCount, Math.max(0, session.step + by)) }
}
