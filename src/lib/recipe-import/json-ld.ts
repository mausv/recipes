import { RECIPE_LIMITS } from '../validation/recipe'

export const NO_RECIPE = 'No recipe found on that page'
export const MAX_DESCRIPTION = 5_000
export const MAX_INGREDIENT_LINE = 500
const MAX_DEPTH = 32

export type ExtractedRecipe = {
  title: string
  description: string | null
  servings: number | null
  tags: string[]
  ingredients: string[]
  steps: string[]
  imageUrl: string | null
}

type JsonObject = Record<string, unknown>

const ENTITIES: Record<string, string> = {
  amp: '&',
  lt: '<',
  gt: '>',
  quot: '"',
  apos: "'",
  nbsp: ' ',
  ndash: '–',
  mdash: '—',
  hellip: '…',
  lsquo: '‘',
  rsquo: '’',
  ldquo: '“',
  rdquo: '”',
  deg: '°',
  frac12: '½',
  frac14: '¼',
  frac34: '¾',
  times: '×',
  iexcl: '¡',
  iquest: '¿',
  aacute: 'á',
  eacute: 'é',
  iacute: 'í',
  oacute: 'ó',
  uacute: 'ú',
  ntilde: 'ñ',
  uuml: 'ü',
  Aacute: 'Á',
  Eacute: 'É',
  Iacute: 'Í',
  Oacute: 'Ó',
  Uacute: 'Ú',
  Ntilde: 'Ñ',
  agrave: 'à',
  egrave: 'è',
  ccedil: 'ç',
}

function decodeEntities(text: string) {
  return text.replace(/&(#x[\da-f]+|#\d+|[a-z]+\d*);/gi, (entity, code: string) => {
    if (code.startsWith('#')) {
      const point = /^#x/i.test(code) ? parseInt(code.slice(2), 16) : Number(code.slice(1))
      return point <= 0x10ffff ? String.fromCodePoint(point) : entity
    }
    return Object.hasOwn(ENTITIES, code) ? ENTITIES[code] : entity
  })
}

function stripTags(text: string) {
  return text
    .replace(/<[^<>]*>/g, ' ')
    .replace(/\s+/g, ' ')
    .replace(/ ([,.;:!?])/g, '$1')
    .trim()
}

function cleanText(text: string) {
  return stripTags(decodeEntities(text))
}

function textLines(text: string) {
  return decodeEntities(text)
    .split(/<br\s*\/?>|<\/(?:p|li|div|h[1-6])>|\n/i)
    .map(stripTags)
    .filter(Boolean)
}

function isObject(value: unknown): value is JsonObject {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

function strings(value: unknown) {
  return (Array.isArray(value) ? value : [value]).filter((v) => typeof v === 'string')
}

function unwrap(text: string) {
  let json = text.trim()
  if (json.startsWith('<!--')) json = json.slice(4)
  if (json.endsWith('-->')) json = json.slice(0, -3)
  const start = json.trimStart()
  const afterSlashes = start.startsWith('//') ? start.slice(2).trimStart() : start
  if (afterSlashes.startsWith('<![CDATA[')) json = afterSlashes.slice(9)
  const end = json.trimEnd()
  if (end.endsWith(']]>')) {
    const beforeEnd = end.slice(0, -3).trimEnd()
    json = beforeEnd.endsWith('//') ? beforeEnd.slice(0, -2) : beforeEnd
  }
  return json
}

function parseBlock(text: string): unknown {
  const json = unwrap(text).replace(/[\u0000-\u001f]+/g, ' ')
  try {
    return JSON.parse(json)
  } catch {
    return undefined
  }
}

function jsonLdBlocks(html: string) {
  const blocks: unknown[] = []
  const open = /<script\b/gi
  const close = /<\/script/gi
  while (open.exec(html)) {
    const tagEnd = html.indexOf('>', open.lastIndex)
    if (tagEnd < 0) break
    close.lastIndex = tagEnd + 1
    const end = close.exec(html)
    if (!end) break
    const attributes = html.slice(open.lastIndex, tagEnd)
    open.lastIndex = close.lastIndex
    if (!/\btype\s*=\s*["']?application\/ld\+json/i.test(attributes)) continue
    const parsed = parseBlock(html.slice(tagEnd + 1, end.index))
    if (parsed !== undefined) blocks.push(parsed)
  }
  return blocks
}

function isRecipe(node: JsonObject) {
  return strings(node['@type']).some((type) => /(^|[/:])Recipe$/.test(type))
}

function findRecipe(value: unknown, depth = 0): JsonObject | undefined {
  if (depth > MAX_DEPTH) return undefined
  if (Array.isArray(value)) {
    for (const item of value) {
      const found = findRecipe(item, depth + 1)
      if (found) return found
    }
    return undefined
  }
  if (!isObject(value)) return undefined
  return isRecipe(value) ? value : findRecipe(Object.values(value), depth + 1)
}

function servings(value: unknown, depth = 0): number | null {
  if (depth > MAX_DEPTH) return null
  if (Array.isArray(value)) {
    return value.map((item) => servings(item, depth + 1)).find((n) => n !== null) ?? null
  }
  if (typeof value === 'number') return value >= 1 ? Math.round(value) : null
  if (typeof value !== 'string') return null
  const count = Number(/\d+/.exec(value)?.[0])
  return count >= 1 ? count : null
}

function steps(value: unknown, depth = 0): string[] {
  if (depth > MAX_DEPTH) return []
  if (typeof value === 'string') return textLines(value)
  if (Array.isArray(value)) return value.flatMap((item) => steps(item, depth + 1))
  if (!isObject(value)) return []
  if (value.itemListElement !== undefined) return steps(value.itemListElement, depth + 1)
  return steps(value.text ?? value.name ?? value.item, depth + 1)
}

function tags(...values: unknown[]) {
  const all = values
    .flatMap(strings)
    .flatMap((text) => text.split(','))
    .map((tag) => cleanText(tag).toLowerCase())
  return [...new Set(all.filter(Boolean))]
}

function limit(texts: string[], count: number, length: number) {
  return texts.slice(0, count).map((text) => text.slice(0, length))
}

function imageUrl(value: unknown, pageUrl: string, depth = 0): string | null {
  if (depth > MAX_DEPTH) return null
  if (Array.isArray(value)) {
    return value.map((item) => imageUrl(item, pageUrl, depth + 1)).find(Boolean) ?? null
  }
  if (isObject(value)) return imageUrl(value.url ?? value.contentUrl, pageUrl, depth + 1)
  if (typeof value !== 'string') return null
  const text = decodeEntities(value.trim())
  if (!URL.canParse(text, pageUrl)) return null
  const url = new URL(text, pageUrl)
  return url.protocol === 'http:' || url.protocol === 'https:' ? url.href : null
}

export function extractRecipe(html: string, pageUrl: string) {
  const recipe = findRecipe(jsonLdBlocks(html))
  if (!recipe) return { error: NO_RECIPE }
  const [title = ''] = strings(recipe.name).map(cleanText)
  const [description = null] = strings(recipe.description).map(cleanText).filter(Boolean)
  const ingredients = strings(recipe.recipeIngredient ?? recipe.ingredients)
    .map(cleanText)
    .filter(Boolean)
  const extracted: ExtractedRecipe = {
    title: title.slice(0, RECIPE_LIMITS.title),
    description: description && description.slice(0, MAX_DESCRIPTION),
    servings: servings(recipe.recipeYield),
    tags: limit(
      tags(recipe.keywords, recipe.recipeCategory, recipe.recipeCuisine),
      RECIPE_LIMITS.tags,
      RECIPE_LIMITS.tag
    ),
    ingredients: limit(ingredients, RECIPE_LIMITS.ingredients, MAX_INGREDIENT_LINE),
    steps: limit(steps(recipe.recipeInstructions), RECIPE_LIMITS.steps, RECIPE_LIMITS.step),
    imageUrl: imageUrl(recipe.image, pageUrl),
  }
  return { recipe: extracted }
}
