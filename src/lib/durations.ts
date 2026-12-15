export type Segment = { text: string; seconds: number | null }

const fractions = new Map([
  ['½', 1 / 2],
  ['¼', 1 / 4],
  ['¾', 3 / 4],
  ['⅓', 1 / 3],
  ['⅔', 2 / 3],
])

const fraction = `[${[...fractions.keys()].join('')}]`
const number = String.raw`(?:\d+\s+\d+/\d+|\d+/\d+|\d+(?:[.,]\d+)?(?:\s?${fraction})?|${fraction})`
const article = '(?:an?|una?)'
const wordEnd = String.raw`(?![\p{L}\p{N}])`
const andAHalf = String.raw`(?:\s+(?:and\s+a\s+half|y\s+medi[ao])${wordEnd})`
const range = String.raw`(?:\s*[-–—]\s*|\s+(?:to|or|a|o)\s+)${number}`
const amount = `${number}(?:${range}|${andAHalf})?`
const units = {
  hour: '(?:hours?|horas?|hrs?|h)',
  minute: '(?:minutes?|minutos?|mins?)',
  second: '(?:seconds?|segundos?|secs?|segs?|s)',
}

function part(unit: string, articleWords?: string) {
  const counted = String.raw`${amount}[\s-]*${unit}`
  return articleWords
    ? String.raw`(?:${counted}|${article}\s+${articleWords})${wordEnd}`
    : `${counted}${wordEnd}`
}

const hour = `${part(units.hour, '(?:hour|hora)')}${andAHalf}?`
const minute = part(units.minute, '(?:minute|minuto)')
const second = part(units.second)
const separator = String.raw`\s*(?:,\s*)?(?:(?:and|y)\s+)?`
const halfHour = String.raw`half\s+(?:an?\s+)?hour|media\s+hora`
const hourAndAHalf = String.raw`hora\s+y\s+media`

const durationPattern = new RegExp(
  String.raw`(?<![\p{L}\p{N}½¼¾⅓⅔.,/])(?:(?:${halfHour}|${hourAndAHalf})${wordEnd}|${hour}(?:${separator}${minute})?(?:${separator}${second})?|${minute}(?:${separator}${second})?|${second})`,
  'giu'
)

const partPattern = new RegExp(
  String.raw`(?<![\p{L}\p{N}½¼¾⅓⅔.,/])(?<value>${number}|${article})(?:${range}|(?<half>${andAHalf}))?[\s-]*(?<unit>${units.hour}|${units.minute}|${units.second})${wordEnd}(?<unitHalf>${andAHalf})?`,
  'giu'
)

const unitSeconds = new Map([
  ['h', 3600],
  ['m', 60],
  ['s', 1],
])

function parseNumber(text: string) {
  if (new RegExp(`^${article}$`, 'i').test(text)) return 1
  const mixed = text.match(/^(\d+)\s+(\d+)\/(\d+)$/)
  if (mixed) return Number(mixed[1]) + Number(mixed[2]) / Number(mixed[3])
  const ratio = text.match(/^(\d+)\/(\d+)$/)
  if (ratio) return Number(ratio[1]) / Number(ratio[2])
  const [, whole = '0', symbol = ''] = text.match(/^(\d+(?:[.,]\d+)?)?\s?(.)?$/u) ?? []
  return Number(whole.replace(',', '.')) + (fractions.get(symbol) ?? 0)
}

function secondsIn(text: string) {
  if (new RegExp(`^(?:${halfHour})$`, 'i').test(text)) return 1800
  if (new RegExp(`^${hourAndAHalf}$`, 'i').test(text)) return 5400
  let total = 0
  for (const { groups } of text.matchAll(partPattern)) {
    if (!groups) continue
    const half = groups.half || groups.unitHalf ? 0.5 : 0
    const unit = unitSeconds.get(groups.unit.charAt(0).toLowerCase()) ?? 0
    total += (parseNumber(groups.value) + half) * unit
  }
  return Math.round(total)
}

export function splitDurations(text: string): Segment[] {
  const segments: Segment[] = []
  let last = 0
  for (const match of text.matchAll(durationPattern)) {
    const seconds = secondsIn(match[0])
    if (!Number.isFinite(seconds) || seconds <= 0) continue
    if (match.index > last) segments.push({ text: text.slice(last, match.index), seconds: null })
    segments.push({ text: match[0], seconds })
    last = match.index + match[0].length
  }
  if (last < text.length) segments.push({ text: text.slice(last), seconds: null })
  return segments
}
