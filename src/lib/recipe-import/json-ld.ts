export const NO_RECIPE = 'No recipe found on that page'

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
    .replace(/<[^>]*>/g, ' ')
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

function parseBlock(text: string): unknown {
  const json = text
    .trim()
    .replace(/^<!--|-->$/g, '')
    .replace(/^\s*(\/\/)?\s*<!\[CDATA\[|(\/\/)?\s*\]\]>\s*$/g, '')
    .replace(/[\u0000-\u001f]+/g, ' ')
  try {
    return JSON.parse(json)
  } catch {
    return undefined
  }
}

function jsonLdBlocks(html: string) {
  const blocks: unknown[] = []
  for (const [, attributes, body] of html.matchAll(/<script\b([^>]*)>([\s\S]*?)<\/script\s*>/gi)) {
    if (!/\btype\s*=\s*["']?application\/ld\+json/i.test(attributes)) continue
    const parsed = parseBlock(body)
    if (parsed !== undefined) blocks.push(parsed)
  }
  return blocks
}

function isRecipe(node: JsonObject) {
  return strings(node['@type']).some((type) => /(^|[/:])Recipe$/.test(type))
}

function findRecipe(value: unknown): JsonObject | undefined {
  if (Array.isArray(value)) {
    for (const item of value) {
      const found = findRecipe(item)
      if (found) return found
    }
    return undefined
  }
  if (!isObject(value)) return undefined
  return isRecipe(value) ? value : findRecipe(Object.values(value))
}

function servings(value: unknown): number | null {
  if (Array.isArray(value)) return value.map(servings).find((n) => n !== null) ?? null
  if (typeof value === 'number') return value >= 1 ? Math.round(value) : null
  if (typeof value !== 'string') return null
  const count = Number(/\d+/.exec(value)?.[0])
  return count >= 1 ? count : null
}

function steps(value: unknown): string[] {
  if (typeof value === 'string') return textLines(value)
  if (Array.isArray(value)) return value.flatMap(steps)
  if (!isObject(value)) return []
  if (value.itemListElement !== undefined) return steps(value.itemListElement)
  return steps(value.text ?? value.name ?? value.item)
}

function tags(...values: unknown[]) {
  const all = values
    .flatMap(strings)
    .flatMap((text) => text.split(','))
    .map((tag) => cleanText(tag).toLowerCase())
  return [...new Set(all.filter(Boolean))]
}

function imageUrl(value: unknown, pageUrl: string): string | null {
  if (Array.isArray(value)) return value.map((v) => imageUrl(v, pageUrl)).find(Boolean) ?? null
  if (isObject(value)) return imageUrl(value.url ?? value.contentUrl, pageUrl)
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
  const extracted: ExtractedRecipe = {
    title,
    description,
    servings: servings(recipe.recipeYield),
    tags: tags(recipe.keywords, recipe.recipeCategory, recipe.recipeCuisine),
    ingredients: strings(recipe.recipeIngredient ?? recipe.ingredients)
      .map(cleanText)
      .filter(Boolean),
    steps: steps(recipe.recipeInstructions),
    imageUrl: imageUrl(recipe.image, pageUrl),
  }
  return { recipe: extracted }
}
