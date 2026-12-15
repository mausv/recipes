import { describe, expect, it } from 'vitest'
import { RECIPE_LIMITS } from '../validation/recipe'
import { extractRecipe, MAX_DESCRIPTION, MAX_INGREDIENT_LINE, NO_RECIPE } from './json-ld'
import { MAX_PAGE_BYTES } from './safe-fetch'

const PAGE_URL = 'https://example.com/recipes/pancakes'

function script(json: string, type = 'application/ld+json') {
  return `<script type="${type}">${json}</script>`
}

function page(...blocks: string[]) {
  return `<!doctype html><html><head><title>Pancakes</title>${blocks.join('')}</head><body></body></html>`
}

function recipeBlock(fields: Record<string, unknown> = {}) {
  return script(JSON.stringify({ '@context': 'https://schema.org', '@type': 'Recipe', ...fields }))
}

function extract(html: string) {
  const result = extractRecipe(html, PAGE_URL)
  if (result.error !== undefined) throw new Error(result.error)
  return result.recipe
}

describe('extractRecipe', () => {
  describe('finding the recipe', () => {
    it('reads a recipe block', () => {
      expect(extract(page(recipeBlock({ name: 'Pancakes' }))).title).toBe('Pancakes')
    })

    it('fails when the page has no JSON-LD', () => {
      expect(extractRecipe(page('<script>var a = 1</script>'), PAGE_URL)).toEqual({
        error: NO_RECIPE,
      })
    })

    it('fails when the JSON-LD has no recipe', () => {
      const html = page(script(JSON.stringify({ '@type': 'Organization', name: 'Food Co' })))
      expect(extractRecipe(html, PAGE_URL)).toEqual({ error: NO_RECIPE })
    })

    it('skips an invalid JSON block and reads the next one', () => {
      const html = page(script('{ "@type": "Recipe", broken'), recipeBlock({ name: 'Waffles' }))
      expect(extract(html).title).toBe('Waffles')
    })

    it('ignores scripts of other types', () => {
      const html = page(script(JSON.stringify({ '@type': 'Recipe', name: 'Hidden' }), 'text/json'))
      expect(extractRecipe(html, PAGE_URL)).toEqual({ error: NO_RECIPE })
    })

    it('reads a type attribute with single quotes and other attributes', () => {
      const json = JSON.stringify({ '@type': 'Recipe', name: 'Crepes' })
      const html = page(
        `<script class="yoast-schema" type='application/ld+json' nonce="x">${json}</script>`
      )
      expect(extract(html).title).toBe('Crepes')
    })

    it('finds the recipe in a top-level array', () => {
      const json = JSON.stringify([
        { '@type': 'WebSite', name: 'Site' },
        { '@type': 'Recipe', name: 'Tacos' },
      ])
      expect(extract(page(script(json))).title).toBe('Tacos')
    })

    it('finds the recipe in an @graph', () => {
      const json = JSON.stringify({
        '@context': 'https://schema.org',
        '@graph': [
          { '@type': 'WebPage', name: 'Page' },
          { '@type': 'Recipe', name: 'Pozole' },
        ],
      })
      expect(extract(page(script(json))).title).toBe('Pozole')
    })

    it('accepts @type as an array', () => {
      const json = JSON.stringify({ '@type': ['Recipe', 'NewsArticle'], name: 'Mole' })
      expect(extract(page(script(json))).title).toBe('Mole')
    })

    it('accepts a full schema.org type URL', () => {
      const json = JSON.stringify({ '@type': 'http://schema.org/Recipe', name: 'Flan' })
      expect(extract(page(script(json))).title).toBe('Flan')
    })

    it('finds a recipe nested inside another object', () => {
      const json = JSON.stringify({
        '@type': 'WebPage',
        mainEntity: { '@type': 'Article', about: { '@type': 'Recipe', name: 'Churros' } },
      })
      expect(extract(page(script(json))).title).toBe('Churros')
    })

    it('tolerates raw line breaks inside JSON strings', () => {
      const json = '{"@type": "Recipe", "name": "Soup", "description": "Warm\nand hearty"}'
      expect(extract(page(script(json))).description).toBe('Warm and hearty')
    })

    it('tolerates a CDATA wrapper', () => {
      const json = `//<![CDATA[\n${JSON.stringify({ '@type': 'Recipe', name: 'Salsa' })}\n//]]>`
      expect(extract(page(script(json))).title).toBe('Salsa')
    })

    it('tolerates a CDATA wrapper without comment slashes', () => {
      const json = ` <![CDATA[${JSON.stringify({ '@type': 'Recipe', name: 'Guacamole' })}]]> `
      expect(extract(page(script(json))).title).toBe('Guacamole')
    })

    it('tolerates an HTML comment wrapper', () => {
      const json = `<!--${JSON.stringify({ '@type': 'Recipe', name: 'Sopes' })}-->`
      expect(extract(page(script(json))).title).toBe('Sopes')
    })

    it('reads a script tag written in upper case', () => {
      const json = JSON.stringify({ '@type': 'Recipe', name: 'Elote' })
      expect(extract(page(`<SCRIPT TYPE="application/ld+json">${json}</SCRIPT >`)).title).toBe(
        'Elote'
      )
    })

    it('reads a recipe block that follows other scripts', () => {
      const html = page('<script>var a = "<b>"</script>', recipeBlock({ name: 'Tamales' }))
      expect(extract(html).title).toBe('Tamales')
    })

    it('ignores tags that only start with "script"', () => {
      const json = JSON.stringify({ '@type': 'Recipe', name: 'Hidden' })
      const html = page(`<scripts type="application/ld+json">${json}</scripts>`)
      expect(extractRecipe(html, PAGE_URL)).toEqual({ error: NO_RECIPE })
    })
  })

  describe('text fields', () => {
    it('decodes entities and strips tags from the title', () => {
      expect(extract(page(recipeBlock({ name: 'Mac &amp; <b>cheese</b>' }))).title).toBe(
        'Mac & cheese'
      )
    })

    it('decodes numeric entities', () => {
      expect(extract(page(recipeBlock({ name: 'Mom&#039;s pie &#x2014; best' }))).title).toBe(
        "Mom's pie — best"
      )
    })

    it('decodes encoded tags before stripping them', () => {
      const description = '&lt;p&gt;Fluffy and &lt;em&gt;quick&lt;/em&gt;.&lt;/p&gt;'
      expect(extract(page(recipeBlock({ description }))).description).toBe('Fluffy and quick.')
    })

    it('leaves unknown entities as they are', () => {
      expect(extract(page(recipeBlock({ name: 'Fish &chips; deluxe' }))).title).toBe(
        'Fish &chips; deluxe'
      )
    })

    it('returns an empty title when the recipe has no name', () => {
      expect(extract(page(recipeBlock())).title).toBe('')
    })

    it('returns a null description when there is none', () => {
      expect(extract(page(recipeBlock({ description: '  ' }))).description).toBeNull()
    })

    it('keeps a stray < that does not open a tag', () => {
      expect(extract(page(recipeBlock({ name: 'Rice < 1 cup <b>bowl</b>' }))).title).toBe(
        'Rice < 1 cup bowl'
      )
    })

    it('cuts the title to 200 characters', () => {
      expect(extract(page(recipeBlock({ name: 'a'.repeat(300) }))).title).toBe('a'.repeat(200))
    })

    it('cuts the description to 5,000 characters', () => {
      const { description } = extract(page(recipeBlock({ description: 'a'.repeat(6_000) })))
      expect(description).toBe('a'.repeat(MAX_DESCRIPTION))
    })
  })

  describe('servings', () => {
    it.each([
      ['4', 4],
      [4, 4],
      ['4 servings', 4],
      ['Makes 12 cookies', 12],
      ['Serves 4-6', 4],
      [['6', '6 servings'], 6],
      [['about', '8 portions'], 8],
      [2.6, 3],
    ])('reads %j as %d', (recipeYield, servings) => {
      expect(extract(page(recipeBlock({ recipeYield }))).servings).toBe(servings)
    })

    it.each([[undefined], ['a few'], [0], ['0 servings'], [{ value: 4 }]])(
      'returns null for %j',
      (recipeYield) => {
        expect(extract(page(recipeBlock({ recipeYield }))).servings).toBeNull()
      }
    )
  })

  describe('ingredients', () => {
    it('reads the ingredient lines in order', () => {
      const recipeIngredient = ['2 cups flour', '1 egg']
      expect(extract(page(recipeBlock({ recipeIngredient }))).ingredients).toEqual(recipeIngredient)
    })

    it('decodes entities, strips tags and collapses whitespace', () => {
      const recipeIngredient = ['1 &frac12; cups <a href="/milk">milk</a> ,  warm', '2&nbsp;eggs']
      expect(extract(page(recipeBlock({ recipeIngredient }))).ingredients).toEqual([
        '1 ½ cups milk, warm',
        '2 eggs',
      ])
    })

    it('drops empty lines', () => {
      const recipeIngredient = ['1 egg', '  ', '<span></span>']
      expect(extract(page(recipeBlock({ recipeIngredient }))).ingredients).toEqual(['1 egg'])
    })

    it('reads the legacy ingredients property', () => {
      expect(extract(page(recipeBlock({ ingredients: ['1 egg'] }))).ingredients).toEqual(['1 egg'])
    })

    it('returns no lines when the recipe lists none', () => {
      expect(extract(page(recipeBlock())).ingredients).toEqual([])
    })

    it('cuts each line to 500 characters', () => {
      const recipeIngredient = ['a'.repeat(600)]
      expect(extract(page(recipeBlock({ recipeIngredient }))).ingredients).toEqual([
        'a'.repeat(MAX_INGREDIENT_LINE),
      ])
    })

    it('keeps at most 300 lines', () => {
      const recipeIngredient = Array.from({ length: 400 }, (_, i) => `${i + 1} eggs`)
      const { ingredients } = extract(page(recipeBlock({ recipeIngredient })))
      expect(ingredients).toEqual(recipeIngredient.slice(0, RECIPE_LIMITS.ingredients))
    })
  })

  describe('steps', () => {
    function stepsOf(recipeInstructions: unknown) {
      return extract(page(recipeBlock({ recipeInstructions }))).steps
    }

    it('splits a plain string on line breaks', () => {
      expect(stepsOf('Mix the batter.\nCook on a hot pan.\n\n')).toEqual([
        'Mix the batter.',
        'Cook on a hot pan.',
      ])
    })

    it('splits an HTML string on paragraphs, list items and breaks', () => {
      expect(stepsOf('<ol><li>Mix.</li><li>Rest.</li></ol><p>Cook.</p>Serve.<br/>Eat.')).toEqual([
        'Mix.',
        'Rest.',
        'Cook.',
        'Serve.',
        'Eat.',
      ])
    })

    it('reads an array of strings', () => {
      expect(stepsOf(['Mix.', 'Cook.'])).toEqual(['Mix.', 'Cook.'])
    })

    it('reads HowToStep objects', () => {
      expect(
        stepsOf([
          { '@type': 'HowToStep', text: 'Whisk the eggs.' },
          { '@type': 'HowToStep', name: 'Fold', text: 'Fold in the flour.' },
        ])
      ).toEqual(['Whisk the eggs.', 'Fold in the flour.'])
    })

    it('uses the step name when it has no text', () => {
      expect(stepsOf([{ '@type': 'HowToStep', name: 'Bake for 20 minutes.' }])).toEqual([
        'Bake for 20 minutes.',
      ])
    })

    it('flattens HowToSection steps in order', () => {
      expect(
        stepsOf([
          {
            '@type': 'HowToSection',
            name: 'Dough',
            itemListElement: [
              { '@type': 'HowToStep', text: 'Mix the dough.' },
              { '@type': 'HowToStep', text: 'Let it rise.' },
            ],
          },
          {
            '@type': 'HowToSection',
            name: 'Filling',
            itemListElement: [{ '@type': 'HowToStep', text: 'Cook the filling.' }],
          },
          { '@type': 'HowToStep', text: 'Assemble.' },
        ])
      ).toEqual(['Mix the dough.', 'Let it rise.', 'Cook the filling.', 'Assemble.'])
    })

    it('reads list items that wrap their step', () => {
      expect(
        stepsOf({
          '@type': 'ItemList',
          itemListElement: [{ '@type': 'ListItem', item: { '@type': 'HowToStep', text: 'Stir.' } }],
        })
      ).toEqual(['Stir.'])
    })

    it('decodes entities in step text', () => {
      expect(stepsOf([{ '@type': 'HowToStep', text: 'Heat to 180&deg;C &amp; bake.' }])).toEqual([
        'Heat to 180°C & bake.',
      ])
    })

    it('returns no steps when there are none', () => {
      expect(stepsOf(undefined)).toEqual([])
    })

    it('cuts each step to 5,000 characters', () => {
      expect(stepsOf(['a'.repeat(6_000)])).toEqual(['a'.repeat(RECIPE_LIMITS.step)])
    })

    it('keeps at most 200 steps', () => {
      const instructions = Array.from({ length: 300 }, (_, i) => `Step ${i + 1}.`)
      expect(stepsOf(instructions)).toEqual(instructions.slice(0, RECIPE_LIMITS.steps))
    })
  })

  describe('tags', () => {
    function tagsOf(fields: Record<string, unknown>) {
      return extract(page(recipeBlock(fields))).tags
    }

    it('splits comma-separated keywords and lowercases them', () => {
      expect(tagsOf({ keywords: 'Easy, Breakfast,  Sweet ' })).toEqual([
        'easy',
        'breakfast',
        'sweet',
      ])
    })

    it('reads keywords given as an array', () => {
      expect(tagsOf({ keywords: ['Quick', 'Vegan'] })).toEqual(['quick', 'vegan'])
    })

    it('adds the category and cuisine', () => {
      expect(
        tagsOf({ keywords: 'easy', recipeCategory: ['Dessert'], recipeCuisine: 'Mexican' })
      ).toEqual(['easy', 'dessert', 'mexican'])
    })

    it('removes duplicates and blanks', () => {
      expect(tagsOf({ keywords: 'Dessert, , dessert', recipeCategory: 'DESSERT' })).toEqual([
        'dessert',
      ])
    })

    it('decodes entities in tags', () => {
      expect(tagsOf({ keywords: 'Mac &amp; cheese' })).toEqual(['mac & cheese'])
    })

    it('returns no tags when there are none', () => {
      expect(tagsOf({})).toEqual([])
    })

    it('cuts each tag to 100 characters', () => {
      expect(tagsOf({ keywords: 'a'.repeat(150) })).toEqual(['a'.repeat(RECIPE_LIMITS.tag)])
    })

    it('keeps at most 50 tags', () => {
      const keywords = Array.from({ length: 80 }, (_, i) => `tag${i}`)
      expect(tagsOf({ keywords })).toEqual(keywords.slice(0, RECIPE_LIMITS.tags))
    })
  })

  describe('image', () => {
    function imageOf(image: unknown) {
      return extract(page(recipeBlock({ image }))).imageUrl
    }

    it('reads an absolute URL', () => {
      expect(imageOf('https://cdn.example.com/p.jpg')).toBe('https://cdn.example.com/p.jpg')
    })

    it('resolves a relative URL against the page', () => {
      expect(imageOf('/images/p.jpg')).toBe('https://example.com/images/p.jpg')
    })

    it('takes the first URL of an array', () => {
      expect(imageOf(['https://example.com/a.jpg', 'https://example.com/b.jpg'])).toBe(
        'https://example.com/a.jpg'
      )
    })

    it('reads an ImageObject', () => {
      expect(imageOf({ '@type': 'ImageObject', url: 'https://example.com/c.jpg' })).toBe(
        'https://example.com/c.jpg'
      )
    })

    it('reads an array of ImageObjects', () => {
      expect(
        imageOf([
          { '@type': 'ImageObject', contentUrl: 'https://example.com/d.jpg' },
          { '@type': 'ImageObject', url: 'https://example.com/e.jpg' },
        ])
      ).toBe('https://example.com/d.jpg')
    })

    it('decodes entities in the URL', () => {
      expect(imageOf('https://example.com/f.jpg?w=1&amp;h=2')).toBe(
        'https://example.com/f.jpg?w=1&h=2'
      )
    })

    it('skips URLs that are not http or https', () => {
      expect(imageOf(['data:image/png;base64,AAAA', 'https://example.com/g.jpg'])).toBe(
        'https://example.com/g.jpg'
      )
    })

    it('returns null when there is no image', () => {
      expect(imageOf(undefined)).toBeNull()
    })
  })

  describe('deeply nested JSON-LD', () => {
    const depth = 100_000
    const nested = '['.repeat(depth) + ']'.repeat(depth)

    it('reports no recipe for nested arrays', () => {
      expect(extractRecipe(page(script(nested)), PAGE_URL)).toEqual({ error: NO_RECIPE })
    })

    it('reports no recipe for nested objects', () => {
      const json = '{"a":'.repeat(depth) + '1' + '}'.repeat(depth)
      expect(extractRecipe(page(script(json)), PAGE_URL)).toEqual({ error: NO_RECIPE })
    })

    it('returns no steps for nested instructions', () => {
      const instructions = '{"itemListElement":'.repeat(depth) + '"Stir."' + '}'.repeat(depth)
      const json = `{"@type":"Recipe","name":"Deep","recipeInstructions":${instructions}}`
      expect(extract(page(script(json))).steps).toEqual([])
    })

    it('returns null servings for a nested yield', () => {
      const json = `{"@type":"Recipe","name":"Deep","recipeYield":${nested}}`
      expect(extract(page(script(json))).servings).toBeNull()
    })

    it('returns no image for a nested image', () => {
      const json = `{"@type":"Recipe","name":"Deep","image":${nested}}`
      expect(extract(page(script(json))).imageUrl).toBeNull()
    })

    it('still finds a recipe nested a few levels down', () => {
      const json = JSON.stringify({ a: [{ b: [{ c: { '@type': 'Recipe', name: 'Mole' } }] }] })
      expect(extract(page(script(json))).title).toBe('Mole')
    })
  })

  describe('hostile pages of the maximum size', () => {
    function fill(unit: string, size = MAX_PAGE_BYTES - 200) {
      return unit.repeat(Math.floor(size / unit.length))
    }

    function timed(html: string) {
      const start = performance.now()
      const result = extractRecipe(html, PAGE_URL)
      return { result, ms: performance.now() - start }
    }

    it.each([
      ['unclosed script tags', fill('<script>')],
      ['script tags without a closing bracket', fill('<script ')],
      ['a script that never closes', `<script type="application/ld+json">${fill('x')}`],
      ['a block padded with whitespace', script(`{"name":"x"${fill(' ')}`)],
      ['a block that starts with slashes and whitespace', script(`//${fill(' ')}{}`)],
      ['whitespace inside the script tag', `<script type${fill(' ')}>{}</script>`],
    ])('reports no recipe quickly for %s', (_label, html) => {
      const { result, ms } = timed(html)
      expect(result).toEqual({ error: NO_RECIPE })
      expect(ms).toBeLessThan(4000)
    })

    it.each([
      ['unclosed angle brackets in the steps', { recipeInstructions: fill('<') }],
      ['unclosed angle brackets in the title', { name: fill('<') }],
      ['unclosed line breaks in the steps', { recipeInstructions: fill('<br ') }],
      ['an unterminated entity in the title', { name: `&${fill('a')}` }],
      ['a long run of comma-separated keywords', { keywords: fill('a,') }],
    ])('reads the recipe quickly despite %s', (_label, fields) => {
      const { result, ms } = timed(recipeBlock({ name: 'x', ...fields }))
      expect(result.error).toBeUndefined()
      expect(ms).toBeLessThan(4000)
    })

    it('reads a recipe quickly when its block ends in a long whitespace run', () => {
      const { result, ms } = timed(script(`{"@type":"Recipe","name":"Pozole"${fill(' ')}}`))
      expect(result.recipe?.title).toBe('Pozole')
      expect(ms).toBeLessThan(4000)
    })
  })
})
