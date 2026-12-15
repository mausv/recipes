'use client'

import {
  BellRing,
  ChevronLeft,
  ChevronRight,
  CookingPot,
  ListChecks,
  Pause,
  Play,
  Timer as TimerIcon,
  X,
} from 'lucide-react'
import Image from 'next/image'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { useEffect, useRef, useState, useSyncExternalStore, useTransition } from 'react'
import { logCook } from '@/actions/cooks'
import { RatingInput } from '@/components/star-rating'
import { Button, buttonVariants } from '@/components/ui/button'
import { Checkbox } from '@/components/ui/checkbox'
import {
  Sheet,
  SheetClose,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
  SheetTrigger,
} from '@/components/ui/sheet'
import { useT, useTError } from '@/i18n/client'
import {
  type CookSession,
  cookSessionKey,
  moveStep,
  parseCookSession,
  toggleChecked,
} from '@/lib/cook-session'
import type { Segment } from '@/lib/durations'
import type { scaledIngredientGroups } from '@/lib/scaling'
import {
  dismissTimer,
  formatClock,
  pauseTimer,
  remainingMs,
  resumeTimer,
  startTimer,
  type Timer,
  tickTimers,
} from '@/lib/timers'
import { cn, localDate } from '@/lib/utils'

type Step = {
  id: string
  text: string
  segments: Segment[]
  image: { src: string; width: number; height: number } | null
}

type Group = ReturnType<typeof scaledIngredientGroups>[number]

const listeners = new Set<() => void>()

function subscribeSession(listener: () => void) {
  listeners.add(listener)
  return () => {
    listeners.delete(listener)
  }
}

function readSession(key: string, stepCount: number) {
  return parseCookSession(sessionStorage.getItem(key), stepCount)
}

function changeSession(
  key: string,
  stepCount: number,
  change: (session: CookSession) => CookSession
) {
  sessionStorage.setItem(key, JSON.stringify(change(readSession(key, stepCount))))
  for (const listener of listeners) listener()
}

function changeTimers(
  key: string,
  stepCount: number,
  update: (timers: Timer[], now: number) => Timer[]
) {
  const now = Date.now()
  changeSession(key, stepCount, (session) => ({ ...session, timers: update(session.timers, now) }))
}

let clock = 0

function subscribeClock(listener: () => void) {
  clock = Date.now()
  const id = setInterval(() => {
    clock = Date.now()
    listener()
  }, 250)
  return () => clearInterval(id)
}

let audio: AudioContext | null = null

function unlockAudio() {
  audio ??= new AudioContext()
  audio.resume()
}

function ring() {
  audio ??= new AudioContext()
  const start = audio.currentTime
  for (const [i, frequency] of [880, 1175, 880, 1175].entries()) {
    const at = start + i * 0.22
    const oscillator = audio.createOscillator()
    const gain = audio.createGain()
    oscillator.frequency.value = frequency
    gain.gain.setValueAtTime(0.0001, at)
    gain.gain.exponentialRampToValueAtTime(0.3, at + 0.02)
    gain.gain.exponentialRampToValueAtTime(0.0001, at + 0.18)
    oscillator.connect(gain).connect(audio.destination)
    oscillator.start(at)
    oscillator.stop(at + 0.2)
  }
  if ('vibrate' in navigator) navigator.vibrate([300, 150, 300])
}

function useWakeLock() {
  useEffect(() => {
    if (!('wakeLock' in navigator)) return
    let lock: Promise<WakeLockSentinel | null> = Promise.resolve(null)
    function acquire() {
      if (document.visibilityState !== 'visible') return
      lock = navigator.wakeLock.request('screen').catch(() => null)
    }
    acquire()
    document.addEventListener('visibilitychange', acquire)
    return () => {
      document.removeEventListener('visibilitychange', acquire)
      lock.then((sentinel) => sentinel?.release())
    }
  }, [])
}

export function CookMode({
  recipeId,
  title,
  servings,
  groups,
  steps,
}: {
  recipeId: string
  title: string
  servings: string
  groups: Group[]
  steps: Step[]
}) {
  const t = useT()
  const tError = useTError()
  const router = useRouter()
  const [rating, setRating] = useState<number | null>(null)
  const [logError, setLogError] = useState<string | null>(null)
  const [startedTimer, setStartedTimer] = useState<string | null>(null)
  const [logging, startLogging] = useTransition()
  const key = cookSessionKey(recipeId)
  const stepCount = steps.length
  const session = parseCookSession(
    useSyncExternalStore(
      subscribeSession,
      () => sessionStorage.getItem(key),
      () => null
    ),
    stepCount
  )
  const now = useSyncExternalStore(
    subscribeClock,
    () => clock,
    () => 0
  )
  const heading = useRef<HTMLHeadingElement>(null)
  const main = useRef<HTMLElement>(null)
  const step = steps.at(session.step)
  const done = step === undefined
  const recipeHref = `/recipes/${recipeId}`

  useWakeLock()

  useEffect(() => {
    const { finished } = tickTimers(readSession(key, stepCount).timers, now)
    if (finished.length === 0) return
    changeSession(key, stepCount, (s) => ({ ...s, timers: tickTimers(s.timers, now).timers }))
    ring()
  }, [key, now, stepCount])

  useEffect(() => {
    function onKeyDown(event: KeyboardEvent) {
      if (event.altKey || event.ctrlKey || event.metaKey || event.shiftKey) return
      if (event.target instanceof Element && event.target.closest('input, textarea, [role=dialog]'))
        return
      const by = event.key === 'ArrowRight' ? 1 : event.key === 'ArrowLeft' ? -1 : null
      if (by) changeSession(key, stepCount, (s) => moveStep(s, by, stepCount))
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [key, stepCount])

  useEffect(() => {
    heading.current?.focus()
  }, [done])

  useEffect(() => {
    main.current?.scrollTo({ top: 0 })
  }, [session.step])

  function change(update: (session: CookSession) => CookSession) {
    changeSession(key, stepCount, update)
  }

  function move(by: 1 | -1) {
    change((s) => moveStep(s, by, stepCount))
  }

  function updateTimers(update: (timers: Timer[], now: number) => Timer[]) {
    changeTimers(key, stepCount, update)
  }

  function start(id: string, label: string, seconds: number) {
    unlockAudio()
    const index = session.step
    updateTimers((timers, at) => startTimer(timers, { id, step: index, label, seconds }, at))
    setStartedTimer(id)
  }

  function dismiss(id: string) {
    updateTimers((timers) => dismissTimer(timers, id))
    heading.current?.focus()
  }

  function resume(id: string) {
    unlockAudio()
    updateTimers((timers, at) => resumeTimer(timers, id, at))
  }

  function markCooked() {
    setLogError(null)
    startLogging(async () => {
      const result = await logCook({ recipeId, cookedOn: localDate(new Date()), rating })
      if (result.error !== undefined) {
        setLogError(tError(result.error))
        return
      }
      sessionStorage.removeItem(key)
      router.push(recipeHref)
    })
  }

  const ingredients = (
    <Ingredients
      groups={groups}
      checked={session.checked}
      onToggle={(lineId) => change((s) => toggleChecked(s, lineId))}
    />
  )
  const finished = session.timers.filter((timer) => timer.status === 'done')
  const active = session.timers.filter((timer) => timer.status !== 'done')

  return (
    <div className="flex h-dvh">
      <aside className="hidden w-[360px] shrink-0 flex-col overflow-y-auto border-r px-6 pt-8 pb-10 lg:flex">
        <h2 className="text-2xl">{t.recipes.ingredients}</h2>
        <p className="mt-1 text-[13px] text-muted-foreground">{servings}</p>
        <div className="mt-3">{ingredients}</div>
      </aside>

      <div className="flex min-w-0 flex-1 flex-col">
        <header className="border-b pt-[env(safe-area-inset-top)]">
          <div className="flex h-14 items-center gap-2 px-2 md:px-4">
            <Link
              href={recipeHref}
              aria-label={t.cook.exit}
              className={buttonVariants({ variant: 'ghost', size: 'icon' })}
            >
              <X className="size-5" />
            </Link>
            <h1 className="min-w-0 flex-1 truncate text-[19px] leading-none">{title}</h1>
            <Sheet>
              <SheetTrigger render={<Button variant="outline" className="lg:hidden" />}>
                <ListChecks />
                {t.recipes.ingredients}
              </SheetTrigger>
              <SheetContent
                side="bottom"
                showCloseButton={false}
                className="max-h-[85dvh] gap-0 rounded-t-2xl"
              >
                <SheetHeader className="flex-row items-start justify-between border-b px-5 pt-5">
                  <div className="space-y-1">
                    <SheetTitle className="text-2xl">{t.recipes.ingredients}</SheetTitle>
                    <SheetDescription className="text-[13px]">{servings}</SheetDescription>
                  </div>
                  <SheetClose
                    render={
                      <Button
                        variant="ghost"
                        size="icon"
                        aria-label={t.common.close}
                        className="-mt-1 -mr-2"
                      />
                    }
                  >
                    <X />
                  </SheetClose>
                </SheetHeader>
                <div className="overflow-y-auto px-5 pb-[calc(1.25rem+env(safe-area-inset-bottom))] text-base">
                  {ingredients}
                </div>
              </SheetContent>
            </Sheet>
          </div>
          {stepCount > 0 && (
            <div aria-hidden className="flex gap-1 px-4 pb-2.5">
              {steps.map((s, index) => (
                <span
                  key={s.id}
                  className={cn(
                    'h-1 flex-1 rounded-full bg-secondary transition-colors',
                    index <= session.step && 'bg-primary'
                  )}
                />
              ))}
            </div>
          )}
        </header>

        {active.length > 0 && (
          <section aria-label={t.cook.timers} className="border-b">
            <ul className="flex gap-2 overflow-x-auto px-4 py-2.5">
              {active.map((timer) => (
                <TimerChip
                  key={timer.id}
                  timer={timer}
                  now={now}
                  autoFocus={timer.id === startedTimer}
                  onPause={() => updateTimers((timers, at) => pauseTimer(timers, timer.id, at))}
                  onResume={() => resume(timer.id)}
                  onDismiss={() => dismiss(timer.id)}
                />
              ))}
            </ul>
          </section>
        )}

        <main ref={main} className="flex-1 overflow-y-auto">
          <div className="mx-auto max-w-[44rem] px-5 pt-8 pb-12 md:px-10 md:pt-14">
            {step ? (
              <article>
                <h2
                  ref={heading}
                  tabIndex={-1}
                  className="flex items-baseline gap-3 font-medium outline-none"
                >
                  <span className="sr-only">{t.cook.stepOf(session.step + 1, stepCount)}</span>
                  <span
                    aria-hidden
                    className="text-[88px] leading-[0.8] text-primary tabular-nums md:text-[120px]"
                  >
                    {session.step + 1}
                  </span>
                  <span aria-hidden className="font-sans text-[15px] text-muted-foreground">
                    {t.cook.ofTotal(stepCount)}
                  </span>
                </h2>
                <p className="mt-6 font-heading text-[26px] leading-[1.45] text-pretty whitespace-pre-line md:mt-8 md:text-[34px]">
                  {step.segments.map((segment, index) => {
                    const { text, seconds } = segment
                    if (seconds === null) return text
                    const id = `${session.step}:${index}`
                    const timer = session.timers.find((tm) => tm.id === id)
                    return timer ? (
                      <span
                        key={id}
                        className={cn(
                          'rounded-md box-decoration-clone px-1.5 py-0.5',
                          timer.status === 'done'
                            ? 'bg-butter text-foreground dark:text-background'
                            : 'bg-secondary'
                        )}
                      >
                        {`${text} `}
                        <span
                          className={cn(
                            'ml-1 align-middle font-sans text-[0.55em] font-semibold text-muted-foreground tabular-nums dark:text-inherit',
                            timer.status === 'done' && 'text-inherit'
                          )}
                        >
                          {formatClock(remainingMs(timer, now))}
                        </span>
                      </span>
                    ) : (
                      <button
                        key={id}
                        type="button"
                        aria-label={t.cook.startTimer(text)}
                        onClick={() => start(id, text, seconds)}
                        className="relative rounded-md px-1 text-primary underline decoration-primary/50 decoration-dotted decoration-2 underline-offset-[0.2em] after:absolute after:-inset-y-2 hover:bg-secondary"
                      >
                        <TimerIcon
                          aria-hidden
                          className="mr-1 inline size-[0.75em] -translate-y-[0.08em]"
                        />
                        {text}
                      </button>
                    )
                  })}
                </p>
                {step.image && (
                  <Image
                    src={step.image.src}
                    alt={t.recipes.step(session.step + 1)}
                    width={step.image.width}
                    height={step.image.height}
                    unoptimized
                    className="mt-8 h-auto max-h-[50dvh] w-auto max-w-full rounded-lg"
                  />
                )}
              </article>
            ) : (
              <div className="pt-6">
                <h2
                  ref={heading}
                  tabIndex={-1}
                  className="text-[40px] leading-[1.05] tracking-[-0.02em] text-balance outline-none md:text-[56px]"
                >
                  {stepCount > 0 ? t.cook.doneTitle : t.recipes.noSteps}
                </h2>
                {stepCount > 0 && (
                  <p className="mt-3 text-[17px] text-muted-foreground">{t.cook.doneHint}</p>
                )}
                <div className="mt-8">
                  <RatingInput value={rating} onChange={setRating} legend={t.cook.howWasIt} />
                </div>
                {logError && (
                  <p role="alert" className="mt-4 text-sm text-destructive">
                    {logError}
                  </p>
                )}
                <div className="mt-6 flex flex-wrap gap-3">
                  <Button size="lg" disabled={logging} onClick={markCooked}>
                    <CookingPot className="size-5" />
                    {logging ? t.common.saving : t.cook.markCooked}
                  </Button>
                  <Link
                    href={recipeHref}
                    onClick={() => sessionStorage.removeItem(key)}
                    className={buttonVariants({ size: 'lg', variant: 'outline' })}
                  >
                    {t.cook.backToRecipe}
                  </Link>
                </div>
              </div>
            )}
          </div>
          <p aria-live="polite" className="sr-only">
            {step ? `${t.cook.stepOf(session.step + 1, stepCount)}. ${step.text}` : ''}
          </p>
        </main>

        {stepCount > 0 && (
          <nav
            aria-label={t.cook.stepNavigation}
            className="flex gap-3 border-t px-4 pt-3 pb-[calc(0.75rem+env(safe-area-inset-bottom))] md:px-6"
          >
            <Button
              variant="outline"
              size="lg"
              aria-label={t.cook.previousStep}
              disabled={session.step === 0}
              onClick={() => move(-1)}
              className="h-14 w-14 sm:w-auto sm:px-5"
            >
              <ChevronLeft className="size-5" />
              <span className="max-sm:sr-only">{t.cook.previous}</span>
            </Button>
            {!done && (
              <Button
                size="lg"
                onClick={() => move(1)}
                className="h-14 flex-1 text-[17px] md:ml-auto md:max-w-72"
              >
                {session.step === stepCount - 1 ? t.cook.finish : t.cook.next}
                <ChevronRight className="size-5" />
              </Button>
            )}
          </nav>
        )}
      </div>

      {finished.length > 0 && (
        <div className="fixed inset-x-0 top-0 z-50 space-y-2 p-3 pt-[max(0.75rem,env(safe-area-inset-top))]">
          {finished.map((timer) => (
            <div
              key={timer.id}
              role="alert"
              className="mx-auto flex max-w-xl items-center gap-3 rounded-xl bg-butter py-3 pr-3 pl-4 text-foreground shadow-lg dark:text-background"
            >
              <BellRing aria-hidden className="size-6 shrink-0 motion-safe:animate-pulse" />
              <div className="min-w-0 flex-1">
                <p className="font-heading text-xl leading-tight font-medium">{t.cook.timeUp}</p>
                <p className="text-sm">{t.cook.timerFor(timer.label, timer.step + 1)}</p>
              </div>
              <Button
                variant="outline"
                aria-label={t.cook.dismissTimer(timer.label, timer.step + 1)}
                onClick={() => dismiss(timer.id)}
                className="border-current/30 bg-transparent text-current hover:bg-black/10 hover:text-current dark:bg-transparent dark:hover:bg-black/10"
              >
                {t.cook.dismiss}
              </Button>
            </div>
          ))}
        </div>
      )}
    </div>
  )
}

function TimerChip({
  timer,
  now,
  autoFocus,
  onPause,
  onResume,
  onDismiss,
}: {
  timer: Timer
  now: number
  autoFocus: boolean
  onPause: () => void
  onResume: () => void
  onDismiss: () => void
}) {
  const t = useT()
  const paused = timer.status === 'paused'
  return (
    <li className="flex h-12 shrink-0 items-center gap-1 rounded-full bg-secondary pr-1 pl-4">
      <span className="mr-1 flex flex-col">
        <span
          className={cn(
            'font-heading text-xl leading-none font-medium tabular-nums',
            paused && 'text-muted-foreground'
          )}
        >
          {formatClock(remainingMs(timer, now))}
        </span>
        <span className="text-[12px] leading-tight text-muted-foreground">
          {paused ? t.cook.paused : t.cook.timerFor(timer.label, timer.step + 1)}
        </span>
      </span>
      <Button
        variant="ghost"
        size="icon-sm"
        autoFocus={autoFocus}
        aria-label={
          paused
            ? t.cook.resumeTimer(timer.label, timer.step + 1)
            : t.cook.pauseTimer(timer.label, timer.step + 1)
        }
        onClick={paused ? onResume : onPause}
      >
        {paused ? <Play /> : <Pause />}
      </Button>
      <Button
        variant="ghost"
        size="icon-sm"
        aria-label={t.cook.dismissTimer(timer.label, timer.step + 1)}
        onClick={onDismiss}
      >
        <X />
      </Button>
    </li>
  )
}

function Ingredients({
  groups,
  checked,
  onToggle,
}: {
  groups: Group[]
  checked: string[]
  onToggle: (lineId: string) => void
}) {
  const t = useT()
  if (groups.length === 0) return <p className="text-muted-foreground">{t.recipes.noIngredients}</p>
  return groups.map((group) => (
    <div key={group.name ?? ''}>
      {group.name && <h3 className="pt-4 pb-1 text-[19px] font-normal italic">{group.name}</h3>}
      <ul className="divide-y">
        {group.lines.map((line) => {
          const isChecked = checked.includes(line.id)
          return (
            <li key={line.id}>
              <label className="flex cursor-pointer items-start gap-3 py-3">
                <Checkbox
                  checked={isChecked}
                  onCheckedChange={() => onToggle(line.id)}
                  className="mt-px size-6"
                />
                <span
                  className={cn(
                    'min-w-0 flex-1 leading-snug line-through decoration-1 transition-colors duration-150',
                    isChecked
                      ? 'text-muted-foreground decoration-current'
                      : 'decoration-transparent'
                  )}
                >
                  <span className="font-semibold tabular-nums">{line.amount}</span> {line.name}
                  {line.brand && (
                    <span className="block text-[13px] text-muted-foreground">{line.brand}</span>
                  )}
                </span>
                {line.grams && (
                  <span className="pt-0.5 text-[13px] text-muted-foreground tabular-nums">
                    {line.grams}
                  </span>
                )}
              </label>
            </li>
          )
        })}
      </ul>
    </div>
  ))
}
