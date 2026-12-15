import { describe, expect, it } from 'vitest'
import {
  type CookSession,
  cookSessionKey,
  moveStep,
  parseCookSession,
  toggleChecked,
} from './cook-session'

const empty: CookSession = { step: 0, checked: [], timers: [] }

const saved: CookSession = {
  step: 2,
  checked: ['line-1'],
  timers: [
    { id: '0:1', step: 0, label: '10 minutes', seconds: 600, status: 'running', endsAt: 1_000 },
    { id: '1:1', step: 1, label: '1 hour', seconds: 3600, status: 'paused', remaining: 5_000 },
    { id: '2:1', step: 2, label: '45 seconds', seconds: 45, status: 'done' },
  ],
}

describe('cookSessionKey', () => {
  it('is specific to the recipe', () => {
    expect(cookSessionKey('r1')).toBe('cook:r1')
    expect(cookSessionKey('r2')).not.toBe(cookSessionKey('r1'))
  })
})

describe('parseCookSession', () => {
  it('restores a saved session', () => {
    expect(parseCookSession(JSON.stringify(saved), 5)).toEqual(saved)
  })

  it('starts fresh when nothing was saved', () => {
    expect(parseCookSession(null, 5)).toEqual(empty)
  })

  it.each([
    ['not JSON', '{oops'],
    ['the wrong shape', JSON.stringify({ step: 'two' })],
    ['a negative step', JSON.stringify({ ...saved, step: -1 })],
    [
      'an unknown timer status',
      JSON.stringify({ ...saved, timers: [{ ...saved.timers[0], status: 'ringing' }] }),
    ],
    [
      'a running timer without an end time',
      JSON.stringify({
        ...saved,
        timers: [{ id: 'x', step: 0, label: '1 min', seconds: 60, status: 'running' }],
      }),
    ],
  ])('starts fresh from %s', (_, raw) => {
    expect(parseCookSession(raw, 5)).toEqual(empty)
  })

  it('moves to the done state when the recipe now has fewer steps', () => {
    expect(parseCookSession(JSON.stringify({ ...saved, step: 9 }), 3).step).toBe(3)
  })
})

describe('toggleChecked', () => {
  it('checks an ingredient', () => {
    expect(toggleChecked(saved, 'line-2').checked).toEqual(['line-1', 'line-2'])
  })

  it('unchecks a checked ingredient', () => {
    expect(toggleChecked(saved, 'line-1').checked).toEqual([])
  })

  it('keeps the step and timers', () => {
    const next = toggleChecked(saved, 'line-2')
    expect(next.step).toBe(saved.step)
    expect(next.timers).toBe(saved.timers)
  })
})

describe('moveStep', () => {
  it('goes to the next step', () => {
    expect(moveStep(empty, 1, 3).step).toBe(1)
  })

  it('goes back a step', () => {
    expect(moveStep(saved, -1, 3).step).toBe(1)
  })

  it('reaches the done state after the last step', () => {
    expect(moveStep({ ...empty, step: 2 }, 1, 3).step).toBe(3)
  })

  it('stays in the done state', () => {
    expect(moveStep({ ...empty, step: 3 }, 1, 3).step).toBe(3)
  })

  it('stays on the first step', () => {
    expect(moveStep(empty, -1, 3).step).toBe(0)
  })

  it('keeps checked ingredients and timers', () => {
    const next = moveStep(saved, 1, 5)
    expect(next.checked).toBe(saved.checked)
    expect(next.timers).toBe(saved.timers)
  })
})
