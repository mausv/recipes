'use client'

import { createContext, use, useState } from 'react'
import { scaleToAmount, stepServings } from '@/lib/scaling'

type Mode = 'scale' | 'split'

type Anchor = { lineId: string; amount: number }

const ServingsContext = createContext<{
  servings: number
  mode: Mode
  anchor: Anchor | null
  setMode: (mode: Mode) => void
  step: (step: 1 | -1) => void
  scaleTo: (line: { id: string; quantity: number }, amount: number) => void
  reset: () => void
} | null>(null)

export function ServingsProvider({
  baseServings,
  children,
}: {
  baseServings: number
  children: React.ReactNode
}) {
  const [servings, setServings] = useState(baseServings)
  const [mode, setModeState] = useState<Mode>('scale')
  const [anchor, setAnchor] = useState<Anchor | null>(null)

  function setMode(next: Mode) {
    setModeState(next)
    if (next === 'split') setAnchor(null)
  }

  function step(direction: 1 | -1) {
    setAnchor(null)
    setServings((s) => stepServings(s, direction))
  }

  function scaleTo(line: { id: string; quantity: number }, amount: number) {
    setAnchor({ lineId: line.id, amount })
    setServings(scaleToAmount(baseServings, line.quantity, amount).servings)
    setModeState('scale')
  }

  function reset() {
    setAnchor(null)
    setServings(baseServings)
  }

  return (
    <ServingsContext value={{ servings, mode, anchor, setMode, step, scaleTo, reset }}>
      {children}
    </ServingsContext>
  )
}

export function useServings() {
  const value = use(ServingsContext)
  if (!value) throw new Error('useServings must be used inside ServingsProvider')
  return value
}
