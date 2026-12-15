import { describe, expect, it } from 'vitest'
import {
  dismissTimer,
  formatClock,
  pauseTimer,
  remainingMs,
  resumeTimer,
  startTimer,
  type Timer,
  tickTimers,
} from './timers'

const pasta = { id: '0:1', step: 0, label: '10 minutes', seconds: 600 }
const sauce = { id: '2:1', step: 2, label: '45 seconds', seconds: 45 }

function running(at = 0) {
  return startTimer([], pasta, at)
}

describe('startTimer', () => {
  it('adds a running timer that ends after its duration', () => {
    expect(startTimer([], pasta, 1_000)).toEqual([{ ...pasta, status: 'running', endsAt: 601_000 }])
  })

  it('runs several timers side by side', () => {
    const timers = startTimer(running(), sauce, 5_000)
    expect(timers.map((t) => [t.id, t.status])).toEqual([
      ['0:1', 'running'],
      ['2:1', 'running'],
    ])
  })

  it('ignores a second start of the same timer', () => {
    const timers = running(0)
    expect(startTimer(timers, pasta, 30_000)).toBe(timers)
  })

  it('starts a timer again once it was dismissed', () => {
    const timers = dismissTimer(running(0), pasta.id)
    expect(startTimer(timers, pasta, 30_000)).toEqual([
      { ...pasta, status: 'running', endsAt: 630_000 },
    ])
  })
})

describe('pauseTimer', () => {
  it('keeps the time left', () => {
    expect(pauseTimer(running(0), pasta.id, 200_000)).toEqual([
      { ...pasta, status: 'paused', remaining: 400_000 },
    ])
  })

  it('leaves other timers running', () => {
    const timers = startTimer(running(0), sauce, 0)
    expect(pauseTimer(timers, pasta.id, 10_000)[1]).toEqual(timers[1])
  })

  it('does not pause a timer whose time is already up', () => {
    const timers = running(0)
    expect(pauseTimer(timers, pasta.id, 600_000)).toEqual(timers)
  })

  it('leaves a paused timer as it is', () => {
    const paused = pauseTimer(running(0), pasta.id, 100_000)
    expect(pauseTimer(paused, pasta.id, 300_000)).toEqual(paused)
  })
})

describe('resumeTimer', () => {
  it('ends the time left after the moment it resumes', () => {
    const paused = pauseTimer(running(0), pasta.id, 200_000)
    expect(resumeTimer(paused, pasta.id, 900_000)).toEqual([
      { ...pasta, status: 'running', endsAt: 1_300_000 },
    ])
  })

  it('leaves a running timer as it is', () => {
    const timers = running(0)
    expect(resumeTimer(timers, pasta.id, 50_000)).toEqual(timers)
  })
})

describe('dismissTimer', () => {
  it('removes only that timer', () => {
    const timers = startTimer(running(0), sauce, 0)
    expect(dismissTimer(timers, pasta.id).map((t) => t.id)).toEqual([sauce.id])
  })
})

describe('tickTimers', () => {
  it('changes nothing before the end', () => {
    const timers = running(0)
    expect(tickTimers(timers, 599_999)).toEqual({ timers, finished: [] })
  })

  it('keeps the same list when nothing finished', () => {
    const timers = running(0)
    expect(tickTimers(timers, 1_000).timers).toBe(timers)
  })

  it('finishes a timer at its end time and reports it', () => {
    const { timers, finished } = tickTimers(running(0), 600_000)
    expect(timers).toEqual([{ ...pasta, status: 'done' }])
    expect(finished.map((t) => t.id)).toEqual([pasta.id])
  })

  it('finishes a timer that ended while the page was in the background', () => {
    const { timers } = tickTimers(running(0), 5_000_000)
    expect(timers[0].status).toBe('done')
  })

  it('finishes only the timers that are due', () => {
    const { timers, finished } = tickTimers(startTimer(running(0), sauce, 0), 60_000)
    expect(timers.map((t) => t.status)).toEqual(['running', 'done'])
    expect(finished.map((t) => t.id)).toEqual([sauce.id])
  })

  it('does not finish a paused timer', () => {
    const paused = pauseTimer(running(0), pasta.id, 1_000)
    expect(tickTimers(paused, 10_000_000).finished).toEqual([])
  })

  it('reports a finished timer only once', () => {
    const { timers } = tickTimers(running(0), 600_000)
    expect(tickTimers(timers, 700_000).finished).toEqual([])
  })
})

describe('remainingMs', () => {
  it('counts down from the end time while running', () => {
    expect(remainingMs(running(0)[0], 250_000)).toBe(350_000)
  })

  it('never goes below zero', () => {
    expect(remainingMs(running(0)[0], 900_000)).toBe(0)
  })

  it('never exceeds the duration', () => {
    expect(remainingMs(running(10_000)[0], 0)).toBe(600_000)
  })

  it('stays put while paused', () => {
    const [paused] = pauseTimer(running(0), pasta.id, 200_000)
    expect(remainingMs(paused, 0)).toBe(400_000)
    expect(remainingMs(paused, 9_000_000)).toBe(400_000)
  })

  it('is zero once done', () => {
    const done: Timer = { ...pasta, status: 'done' }
    expect(remainingMs(done, 0)).toBe(0)
  })
})

describe('formatClock', () => {
  it.each([
    [600_000, '10:00'],
    [59_001, '1:00'],
    [59_000, '0:59'],
    [500, '0:01'],
    [0, '0:00'],
    [3_600_000, '1:00:00'],
    [5_430_000, '1:30:30'],
    [3_605_000, '1:00:05'],
  ])('shows %i ms as %s', (ms, clock) => {
    expect(formatClock(ms)).toBe(clock)
  })
})
