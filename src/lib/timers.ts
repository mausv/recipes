import { z } from 'zod'

const timerBase = z.object({
  id: z.string(),
  step: z.number().int().min(0),
  label: z.string(),
  seconds: z.number().positive(),
})

export const timerSchema = z.discriminatedUnion('status', [
  timerBase.extend({ status: z.literal('running'), endsAt: z.number() }),
  timerBase.extend({ status: z.literal('paused'), remaining: z.number().min(0) }),
  timerBase.extend({ status: z.literal('done') }),
])

export type Timer = z.infer<typeof timerSchema>
type TimerBase = z.infer<typeof timerBase>

function base({ id, step, label, seconds }: Timer): TimerBase {
  return { id, step, label, seconds }
}

export function startTimer(timers: Timer[], timer: TimerBase, now: number): Timer[] {
  if (timers.some((t) => t.id === timer.id)) return timers
  return [...timers, { ...timer, status: 'running', endsAt: now + timer.seconds * 1000 }]
}

export function pauseTimer(timers: Timer[], id: string, now: number): Timer[] {
  return timers.map((t) =>
    t.id === id && t.status === 'running' && t.endsAt > now
      ? { ...base(t), status: 'paused', remaining: t.endsAt - now }
      : t
  )
}

export function resumeTimer(timers: Timer[], id: string, now: number): Timer[] {
  return timers.map((t) =>
    t.id === id && t.status === 'paused'
      ? { ...base(t), status: 'running', endsAt: now + t.remaining }
      : t
  )
}

export function dismissTimer(timers: Timer[], id: string) {
  return timers.filter((t) => t.id !== id)
}

export function tickTimers(timers: Timer[], now: number) {
  const finished = timers.filter((t) => t.status === 'running' && t.endsAt <= now)
  if (finished.length === 0) return { timers, finished }
  return {
    timers: timers.map((t): Timer => (finished.includes(t) ? { ...base(t), status: 'done' } : t)),
    finished,
  }
}

export function remainingMs(timer: Timer, now: number) {
  if (timer.status === 'paused') return timer.remaining
  if (timer.status === 'done') return 0
  return Math.min(timer.seconds * 1000, Math.max(0, timer.endsAt - now))
}

export function formatClock(ms: number) {
  const total = Math.ceil(ms / 1000)
  const hours = Math.floor(total / 3600)
  const minutes = Math.floor((total % 3600) / 60)
  const seconds = String(total % 60).padStart(2, '0')
  return hours > 0
    ? `${hours}:${String(minutes).padStart(2, '0')}:${seconds}`
    : `${minutes}:${seconds}`
}
