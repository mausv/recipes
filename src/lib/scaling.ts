export function scaleToAmount(baseServings: number, lineQuantity: number, amount: number) {
  const factor = amount / lineQuantity
  return { factor, servings: baseServings * factor }
}

export function roundServings(servings: number) {
  return Math.round(servings * 10) / 10
}

export function stepServings(servings: number, step: 1 | -1) {
  const shown = roundServings(servings)
  return step === 1 ? Math.floor(shown) + 1 : Math.ceil(shown) - 1
}

export function parseAmount(text: string) {
  const amount = Number(text)
  return Number.isFinite(amount) && amount > 0 ? amount : null
}
