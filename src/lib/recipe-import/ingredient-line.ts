export type ParsedLine = {
  original: string
  quantity: number | null
  unit: string | null
  name: string
}

const UNIT_ALIASES: Record<string, string[]> = {
  g: ['g', 'gr', 'grs', 'gram', 'grams', 'gramme', 'grammes', 'gramo', 'gramos'],
  kg: ['kg', 'kgs', 'kilo', 'kilos', 'kilogram', 'kilograms', 'kilogramo', 'kilogramos'],
  oz: ['oz', 'ounce', 'ounces', 'onza', 'onzas'],
  lb: ['lb', 'lbs', 'pound', 'pounds', 'libra', 'libras'],
  ml: [
    'ml',
    'mls',
    'milliliter',
    'milliliters',
    'millilitre',
    'millilitres',
    'mililitro',
    'mililitros',
  ],
  l: ['l', 'lt', 'lts', 'liter', 'liters', 'litre', 'litres', 'litro', 'litros'],
  tsp: [
    'tsp',
    'tsps',
    'teaspoon',
    'teaspoons',
    'cdta',
    'cdtas',
    'cdita',
    'cditas',
    'cucharadita',
    'cucharaditas',
  ],
  tbsp: [
    'tbsp',
    'tbsps',
    'tbs',
    'tbl',
    'tablespoon',
    'tablespoons',
    'cda',
    'cdas',
    'cucharada',
    'cucharadas',
    'cucharada sopera',
    'cucharadas soperas',
  ],
  cup: ['cup', 'cups', 'taza', 'tazas'],
  'fl oz': [
    'fl oz',
    'fl. oz',
    'fl.oz',
    'fluid ounce',
    'fluid ounces',
    'oz fl',
    'onza líquida',
    'onzas líquidas',
  ],
}

const UNIT_BY_ALIAS = new Map(
  Object.entries(UNIT_ALIASES).flatMap(([unit, aliases]) => aliases.map((a) => [a, unit]))
)

const UNIT = new RegExp(
  `^(${[...UNIT_BY_ALIAS.keys()]
    .sort((a, b) => b.length - a.length)
    .map((a) => a.replace(/[.]/g, '\\.'))
    .join('|')})\\.?(?=[\\s,;()]|$)\\s*`,
  'i'
)

const FRACTIONS: Record<string, string> = {
  '½': '1/2',
  '⅓': '1/3',
  '⅔': '2/3',
  '¼': '1/4',
  '¾': '3/4',
  '⅕': '1/5',
  '⅖': '2/5',
  '⅗': '3/5',
  '⅘': '4/5',
  '⅙': '1/6',
  '⅚': '5/6',
  '⅛': '1/8',
  '⅜': '3/8',
  '⅝': '5/8',
  '⅞': '7/8',
}

const NUMBER = String.raw`\d+[\s-]+\d+\/\d+|\d+\/\d+|\d+(?:[.,]\d+)?`
const AMOUNT = new RegExp(
  String.raw`^(${NUMBER})(?:\s*[-–—]\s*(?:${NUMBER})|\s+(?:to|or|a|o)\s+(?:${NUMBER}))?\s*`,
  'i'
)
const CONTAINER =
  /^(cans?|tins?|jars?|packages?|packets?|bottles?|bags?|box(es)?|latas?|paquetes?|frascos?|botes?|bolsas?|cajas?)\b\s*/i

function toNumber(text: string): number {
  const [whole, fraction] = text.split(/[\s-]+(?=\d+\/)/)
  if (fraction) return toNumber(whole) + toNumber(fraction)
  const [numerator, denominator] = whole.split('/')
  if (denominator) return Number(numerator) / Number(denominator)
  return Number(whole.replace(',', '.'))
}

function readAmount(text: string) {
  const match = AMOUNT.exec(text)
  if (!match) return null
  const value = toNumber(match[1])
  return {
    quantity: Number.isFinite(value) && value > 0 ? Math.round(value * 1000) / 1000 : null,
    rest: text.slice(match[0].length),
  }
}

function readUnit(text: string) {
  const match = UNIT.exec(text)
  if (!match) return null
  return {
    unit: UNIT_BY_ALIAS.get(match[1].toLowerCase()) ?? null,
    rest: text.slice(match[0].length),
  }
}

function cleanName(text: string) {
  return text
    .replace(/^(of|de|del)\s+/i, '')
    .split(',')[0]
    .replace(/\([^()]*\)/g, ' ')
    .replace(/\b(to taste|al gusto)\b/gi, ' ')
    .replace(/\s+/g, ' ')
    .trim()
}

export function parseIngredientLine(line: string): ParsedLine {
  const original = line.trim()
  const text = original
    .replace(/^[-–•*▢□●◦·]+\s*/, '')
    .replace(/⁄/g, '/')
    .replace(/(\d)?([½⅓⅔¼¾⅕⅖⅗⅘⅙⅚⅛⅜⅝⅞])/g, (_, digit: string | undefined, fraction: string) =>
      digit ? `${digit} ${FRACTIONS[fraction]}` : FRACTIONS[fraction]
    )

  const amount = readAmount(text)
  if (!amount) return { original, quantity: null, unit: null, name: cleanName(text) }

  let { quantity, rest } = amount
  let unit: string | null = null
  const inner = /^\(([^)]*)\)\s*/.exec(rest)
  if (inner) {
    rest = rest.slice(inner[0].length)
    const innerAmount = readAmount(inner[1])
    const innerUnit = innerAmount && readUnit(innerAmount.rest)
    if (quantity !== null && innerAmount?.quantity && innerUnit) {
      quantity = Math.round(quantity * innerAmount.quantity * 1000) / 1000
      unit = innerUnit.unit
      rest = rest.replace(CONTAINER, '')
    }
  }
  if (!unit) {
    const found = readUnit(rest)
    if (found) {
      unit = found.unit
      rest = found.rest
    }
  }
  return { original, quantity, unit, name: cleanName(rest) }
}
