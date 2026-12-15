import { Heart, Link2, Plus, Search, Star } from 'lucide-react'
import Form from 'next/form'
import Image from 'next/image'
import Link from 'next/link'
import { buttonVariants } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { formatRating } from '@/i18n/format'
import { getActiveGroup } from '@/lib/active-group'
import { getLocale, getT } from '@/lib/i18n-server'
import { formatKcal } from '@/lib/nutrition'
import {
  listRecipes,
  listTags,
  RECIPE_SORTS,
  type RecipeScope,
  type RecipeSort,
} from '@/lib/recipes'
import { requireUser } from '@/lib/session'
import { cn } from '@/lib/utils'
import { SortMenu } from './sort-menu'

type Filters = {
  q: string
  tag: string
  scope: RecipeScope
  favorites: boolean
  sort: RecipeSort | undefined
}

function href({ q, tag, scope, favorites, sort }: Filters) {
  const params = new URLSearchParams()
  if (q) params.set('q', q)
  if (tag) params.set('tag', tag)
  if (scope !== 'all') params.set('scope', scope)
  if (favorites) params.set('favorites', '1')
  if (sort) params.set('sort', sort)
  const search = params.toString()
  return search ? `/?${search}` : '/'
}

function parseScope(value: string | string[] | undefined): RecipeScope {
  return value === 'mine' || value === 'group' ? value : 'all'
}

function parseSort(value: string | string[] | undefined) {
  return RECIPE_SORTS.find((sort) => sort === value)
}

const linkClass = 'text-primary underline underline-offset-4'

const chipClass =
  'relative flex h-9 items-center gap-1.5 rounded-full border px-3.5 text-sm transition-colors after:absolute after:-inset-y-1'

export default async function RecipesPage({ searchParams }: PageProps<'/'>) {
  const params = await searchParams
  const filters: Filters = {
    q: typeof params.q === 'string' ? params.q.trim() : '',
    tag: typeof params.tag === 'string' ? params.tag : '',
    scope: parseScope(params.scope),
    favorites: params.favorites === '1',
    sort: parseSort(params.sort),
  }
  const { q: query, tag: activeTag, scope, favorites, sort } = filters
  const user = await requireUser()
  const group = await getActiveGroup(user.id)
  const t = await getT()
  const locale = await getLocale()
  const recipes = listRecipes({
    userId: user.id,
    groupId: group.id,
    scope,
    q: query,
    tag: activeTag,
    favorites,
    sort,
  })
  const tags = listTags({ userId: user.id, groupId: group.id, scope })
  const filtered = Boolean(query || activeTag || favorites)
  const defaultSort = query ? 'relevance' : 'newest'
  const sortValues: ('relevance' | RecipeSort)[] = query
    ? ['relevance', ...RECIPE_SORTS]
    : [...RECIPE_SORTS]
  const sortOptions = sortValues.map((value) => ({
    value,
    label: t.recipes.sorts[value],
    href: href({
      ...filters,
      sort: value === 'relevance' || value === defaultSort ? undefined : value,
    }),
  }))
  const currentSort = sort ?? defaultSort
  const scopes: { value: RecipeScope; label: string }[] = [
    { value: 'all', label: t.recipes.scopeAll },
    { value: 'mine', label: t.recipes.scopeMine },
    { value: 'group', label: t.recipes.scopeGroup(group.name) },
  ]

  return (
    <div className="space-y-6">
      <h1 className="sr-only">{t.recipes.title}</h1>
      <div className="flex flex-wrap items-center gap-3 sm:flex-nowrap">
        <Form action="/" className="relative min-w-0 basis-full sm:flex-1 sm:basis-auto">
          <Search className="pointer-events-none absolute top-1/2 left-4 size-4 -translate-y-1/2 text-muted-foreground" />
          <Input
            name="q"
            type="search"
            defaultValue={query}
            placeholder={t.recipes.search}
            aria-label={t.recipes.search}
            className="rounded-full pl-10"
          />
          {activeTag && <input type="hidden" name="tag" value={activeTag} />}
          {scope !== 'all' && <input type="hidden" name="scope" value={scope} />}
          {favorites && <input type="hidden" name="favorites" value="1" />}
          {sort && <input type="hidden" name="sort" value={sort} />}
        </Form>
        <Link href="/recipes/import" className={buttonVariants({ variant: 'outline' })}>
          <Link2 />
          <span className="max-sm:sr-only">{t.recipes.import}</span>
        </Link>
        <Link href="/recipes/new" className={cn(buttonVariants(), 'flex-1 sm:flex-none')}>
          <Plus />
          {t.recipes.newRecipe}
        </Link>
      </div>

      <div className="flex flex-wrap items-center gap-3">
        <nav
          aria-label={t.recipes.scopeLabel}
          className="flex max-w-full rounded-full bg-secondary p-1"
        >
          {scopes.map((s) => (
            <Link
              key={s.value}
              href={href({ ...filters, scope: s.value })}
              aria-current={s.value === scope ? 'page' : undefined}
              className={cn(
                'flex h-11 min-w-0 items-center rounded-full px-4 text-sm transition-colors sm:h-9',
                s.value === scope
                  ? 'bg-background font-medium text-foreground'
                  : 'text-muted-foreground hover:text-foreground'
              )}
            >
              <span className="truncate">{s.label}</span>
            </Link>
          ))}
        </nav>
        <div className="flex items-center gap-2 sm:ml-auto">
          <Link
            href={href({ ...filters, favorites: !favorites })}
            aria-current={favorites ? 'true' : undefined}
            className={cn(
              chipClass,
              'h-11 sm:h-9',
              favorites
                ? 'border-primary bg-primary text-primary-foreground'
                : 'text-muted-foreground hover:text-foreground'
            )}
          >
            <Heart aria-hidden className={cn('size-4', favorites && 'fill-current')} />
            {t.recipes.favorites}
          </Link>
          <SortMenu
            label={t.recipes.sort(t.recipes.sorts[currentSort])}
            value={currentSort}
            options={sortOptions}
          />
        </div>
      </div>

      {tags.length > 0 && (
        <div className="flex flex-wrap gap-2">
          {tags.map((tagName) => (
            <Link
              key={tagName}
              href={href({ ...filters, tag: tagName === activeTag ? '' : tagName })}
              aria-current={tagName === activeTag ? 'true' : undefined}
              className={cn(
                chipClass,
                tagName === activeTag
                  ? 'border-primary bg-primary text-primary-foreground'
                  : 'text-muted-foreground hover:text-foreground'
              )}
            >
              {tagName}
            </Link>
          ))}
        </div>
      )}

      {recipes.length === 0 ? (
        <div className="space-y-2 py-12">
          {favorites && !query && !activeTag ? (
            <>
              <p className="font-heading text-2xl font-medium">{t.recipes.noFavorites}</p>
              <p className="text-muted-foreground">{t.recipes.noFavoritesHint}</p>
            </>
          ) : filtered ? (
            <>
              <p className="font-heading text-2xl font-medium">{t.recipes.noMatch}</p>
              <p className="text-muted-foreground">
                <Link
                  href={href({ q: '', tag: '', scope, favorites: false, sort })}
                  className={linkClass}
                >
                  {t.recipes.clearSearch}
                </Link>
                .
              </p>
            </>
          ) : scope === 'group' ? (
            <>
              <p className="font-heading text-2xl font-medium">
                {t.recipes.nothingShared(group.name)}
              </p>
              <p className="text-muted-foreground">{t.recipes.shareFromPage}</p>
            </>
          ) : (
            <>
              <p className="font-heading text-2xl font-medium">
                {scope === 'mine' ? t.recipes.noneMine : t.recipes.none}
              </p>
              <p className="text-muted-foreground">
                <Link href="/recipes/new" className={linkClass}>
                  {t.recipes.addFirst}
                </Link>
                .
              </p>
            </>
          )}
        </div>
      ) : (
        <ul className="grid gap-x-6 gap-y-10 pt-2 sm:grid-cols-2 lg:grid-cols-3">
          {recipes.map((r) => (
            <li key={r.id}>
              <Link href={`/recipes/${r.id}`} className="group block rounded-lg">
                <div className="relative flex aspect-4/3 items-center justify-center overflow-hidden rounded-lg bg-secondary">
                  {r.coverImageId ? (
                    <Image
                      src={`/api/images/${r.coverImageId}`}
                      alt=""
                      fill
                      unoptimized
                      sizes="(min-width: 1024px) 330px, (min-width: 640px) 50vw, 100vw"
                      className="object-cover"
                      style={{ objectPosition: `${r.coverFocusX}% ${r.coverFocusY}%` }}
                    />
                  ) : (
                    <span
                      aria-hidden
                      className="font-heading text-5xl font-medium text-primary uppercase"
                    >
                      {r.title.charAt(0)}
                    </span>
                  )}
                  {r.isFavorite && (
                    <span className="absolute top-2.5 right-2.5 flex size-8 items-center justify-center rounded-full bg-background/90 text-primary">
                      <Heart aria-hidden className="size-4 fill-current" />
                      <span className="sr-only">{t.recipes.isFavorite}</span>
                    </span>
                  )}
                </div>
                <h2 className="mt-3 text-[22px] leading-tight decoration-1 underline-offset-4 group-hover:underline">
                  {r.title}
                </h2>
                <p className="mt-1 flex flex-wrap items-center gap-x-3 text-sm text-muted-foreground tabular-nums">
                  {t.recipes.cardSummary(r.servings, formatKcal(r.kcalPerServing))}
                  {r.averageRating !== null && (
                    <span className="inline-flex items-center gap-1">
                      <Star aria-hidden className="size-3.5 fill-primary text-primary" />
                      <span aria-hidden>{formatRating(r.averageRating, locale)}</span>
                      <span className="sr-only">
                        {t.recipes.ratedOutOf5(formatRating(r.averageRating, locale))}
                      </span>
                    </span>
                  )}
                </p>
                {r.createdById !== user.id && (
                  <p className="mt-1 text-sm text-muted-foreground">
                    {t.recipes.sharedBy(r.ownerName)}
                  </p>
                )}
                {r.tags.length > 0 && (
                  <div className="mt-2 flex flex-wrap gap-1.5">
                    {r.tags.map((tagName) => (
                      <span
                        key={tagName}
                        className="rounded-full bg-secondary px-2.5 py-1 text-[13px] leading-none text-secondary-foreground"
                      >
                        {tagName}
                      </span>
                    ))}
                  </div>
                )}
              </Link>
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}
