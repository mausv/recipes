import type { cook as en } from '../en/cook'

function servingsLabel(n: number) {
  return `${n} ${n === 1 ? 'porción' : 'porciones'}`
}

export const cook: typeof en = {
  cook: 'Cocinar',
  exit: 'Salir del modo cocina',
  stepOf: (n, total) => `Paso ${n} de ${total}`,
  ofTotal: (total) => `de ${total}`,
  stepNavigation: 'Navegación de pasos',
  previous: 'Anterior',
  previousStep: 'Paso anterior',
  next: 'Siguiente paso',
  finish: 'Terminar',
  servingsScaled: (n) => `Para ${servingsLabel(n)}`,
  servingsSplit: (n) => `La tanda completa, dividida en ${servingsLabel(n)}`,
  timers: 'Temporizadores',
  startTimer: (label) => `Iniciar un temporizador de ${label}`,
  timerFor: (label, step) => `${label}, paso ${step}`,
  paused: 'En pausa',
  pauseTimer: (label, step) => `Pausar el temporizador de ${label} del paso ${step}`,
  resumeTimer: (label, step) => `Reanudar el temporizador de ${label} del paso ${step}`,
  dismissTimer: (label, step) => `Descartar el temporizador de ${label} del paso ${step}`,
  timeUp: 'Se acabó el tiempo',
  dismiss: 'Descartar',
  doneTitle: 'Terminaste todos los pasos',
  doneHint: 'Buen provecho.',
  backToRecipe: 'Volver a la receta',
  howWasIt: '¿Qué tal quedó? Opcional.',
  markCooked: 'Marcar como cocinada',
}
