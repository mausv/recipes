import type { Locale } from '@/i18n'
import { unitLabel } from '@/i18n/format'
import { formatGrams } from './nutrition'
import { formatQuantity } from './units'

type IngredientLine = {
  id: string
  quantity: number
  unit: string
  grams: number
  groupName: string | null
  ingredient: { name: string; brand: string | null }
}

export function scaledIngredientGroups(lines: IngredientLine[], factor: number, locale: Locale) {
  const groups = new Map<string | null, IngredientLine[]>()
  for (const line of lines) {
    groups.set(line.groupName, [...(groups.get(line.groupName) ?? []), line])
  }
  return [...groups].map(([name, groupLines]) => ({
    name,
    lines: groupLines.map((line) => ({
      id: line.id,
      amount: `${formatQuantity(line.quantity * factor)} ${unitLabel(line.unit, locale)}`,
      name: line.ingredient.name,
      brand: line.ingredient.brand,
      grams: line.unit === 'g' ? null : `${formatGrams(line.grams * factor)} g`,
    })),
  }))
}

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
