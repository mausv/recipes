function servingsLabel(n: number) {
  return `${n} ${n === 1 ? 'serving' : 'servings'}`
}

export const cook = {
  cook: 'Cook',
  exit: 'Exit cook mode',
  stepOf: (n: number, total: number) => `Step ${n} of ${total}`,
  ofTotal: (total: number) => `of ${total}`,
  stepNavigation: 'Step navigation',
  previous: 'Previous',
  previousStep: 'Previous step',
  next: 'Next step',
  finish: 'Finish',
  servingsScaled: (n: number) => `For ${servingsLabel(n)}`,
  servingsSplit: (n: number) => `The whole batch, divided into ${servingsLabel(n)}`,
  timers: 'Timers',
  startTimer: (label: string) => `Start a timer for ${label}`,
  timerFor: (label: string, step: number) => `${label}, step ${step}`,
  paused: 'Paused',
  pauseTimer: (label: string, step: number) => `Pause the ${label} timer from step ${step}`,
  resumeTimer: (label: string, step: number) => `Resume the ${label} timer from step ${step}`,
  dismissTimer: (label: string, step: number) => `Dismiss the ${label} timer from step ${step}`,
  timeUp: 'Time’s up',
  dismiss: 'Dismiss',
  doneTitle: 'That’s every step',
  doneHint: 'Enjoy the meal.',
  backToRecipe: 'Back to the recipe',
  howWasIt: 'How was it? Optional.',
  markCooked: 'Mark as cooked',
}
