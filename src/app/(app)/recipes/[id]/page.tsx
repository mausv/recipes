import { Download, Pencil } from 'lucide-react'
import Link from 'next/link'
import { notFound } from 'next/navigation'
import { deleteRecipe } from '@/actions/recipes'
import { ConfirmDeleteButton } from '@/components/confirm-delete-button'
import { Stars } from '@/components/star-rating'
import { buttonVariants } from '@/components/ui/button'
import { dateFormatter, formatCalendarDate, formatRating } from '@/i18n/format'
import { listComments } from '@/lib/comments'
import { listCooks, summarizeCooks } from '@/lib/cooks'
import { isFavorite } from '@/lib/favorites'
import { listGroups } from '@/lib/groups'
import { getLocale, getT } from '@/lib/i18n-server'
import { getNote } from '@/lib/notes'
import { getPublicToken, publicUrl } from '@/lib/public-links'
import { getRecipeWithNutrition, listRecipeShares } from '@/lib/recipes'
import { requireUser } from '@/lib/session'
import { AddToShoppingListButton } from './add-to-shopping-list'
import { CommentForm } from './comment-form'
import { CookButton } from './cook-button'
import { CookForm } from './cook-form'
import { CopyButton } from './copy-button'
import { DeleteCommentButton } from './delete-comment-button'
import { DeleteCookButton } from './delete-cook-button'
import { FavoriteButton } from './favorite-button'
import { NoteForm } from './note-form'
import { PdfButton } from './pdf-button'
import { RecipeView } from './recipe-view'
import { ShareButton } from './share-button'

export default async function RecipePage({ params }: PageProps<'/recipes/[id]'>) {
  const { id } = await params
  const user = await requireUser()
  const recipe = await getRecipeWithNutrition(id, user.id)
  if (!recipe) notFound()
  const t = await getT()
  const locale = await getLocale()
  const commentDate = dateFormatter(locale, { dateStyle: 'medium', timeStyle: 'short' })
  const isOwner = recipe.createdById === user.id
  const comments = listComments(user.id, id)
  const cooks = listCooks(user.id, id)
  const summary = summarizeCooks(cooks)
  const note = getNote(user.id, id)
  const sharedIds = new Set(listRecipeShares(id).map((s) => s.groupId))
  const shareGroups = isOwner
    ? listGroups(user.id).map((g) => ({ id: g.id, name: g.name, shared: sharedIds.has(g.id) }))
    : []
  const token = isOwner ? getPublicToken(id, user.id) : null

  return (
    <RecipeView
      recipe={recipe}
      imageSrc={(imageId) => `/api/images/${imageId}`}
      linkTags
      actions={
        <>
          <CookButton recipeId={id} />
          <FavoriteButton recipeId={id} favorite={isFavorite(user.id, id)} />
          <AddToShoppingListButton recipeId={id} />
          {isOwner && (
            <ShareButton recipeId={id} groups={shareGroups} publicUrl={token && publicUrl(token)} />
          )}
          <PdfButton recipeId={id} />
          <Link href={`/recipes/${id}/edit`} className={buttonVariants({ variant: 'ghost' })}>
            <Pencil />
            {t.common.edit}
          </Link>
          <CopyButton recipeId={id} isOwner={isOwner} />
          {isOwner && (
            <>
              <a
                href={`/api/export?recipe=${id}&images=1`}
                className={buttonVariants({ variant: 'ghost' })}
              >
                <Download />
                {t.recipes.export}
              </a>
              <ConfirmDeleteButton
                title={t.recipes.deleteTitle(recipe.title)}
                description={t.recipes.deleteDescription}
                onConfirmAction={deleteRecipe.bind(null, id)}
                redirectTo="/"
              />
            </>
          )}
        </>
      }
    >
      <section className="space-y-5">
        <div className="space-y-1">
          <h2 className="text-2xl">{t.recipes.cooked}</h2>
          {summary.lastCookedOn === null ? (
            <p className="text-muted-foreground">{t.recipes.notCookedYet}</p>
          ) : (
            <>
              <p className="font-heading text-xl">{t.recipes.cookedTimes(summary.count)}</p>
              <p className="text-sm text-muted-foreground">
                {t.recipes.lastCooked(formatCalendarDate(summary.lastCookedOn, locale))}
              </p>
              {summary.averageRating !== null && (
                <p className="flex items-center gap-2 text-sm text-muted-foreground">
                  <Stars rating={summary.averageRating} className="text-base" />
                  {t.recipes.averageRating(
                    formatRating(summary.averageRating, locale),
                    summary.ratingCount
                  )}
                </p>
              )}
            </>
          )}
        </div>
        <CookForm recipeId={id} />
        {cooks.length > 0 && (
          <ul className="divide-y">
            {cooks.map((cook) => (
              <li key={cook.id} className="flex items-start gap-2 py-4 first:pt-0">
                <div className="min-w-0 flex-1 space-y-1">
                  <p className="flex flex-wrap items-baseline gap-x-2">
                    <span className="font-medium">{cook.user.name}</span>
                    <time dateTime={cook.cookedOn} className="text-[13px] text-muted-foreground">
                      {formatCalendarDate(cook.cookedOn, locale)}
                    </time>
                  </p>
                  {cook.rating !== null && (
                    <p>
                      <Stars rating={cook.rating} className="align-[-2px] text-sm" />
                      <span className="sr-only">{t.recipes.ratedOutOf5(String(cook.rating))}</span>
                    </p>
                  )}
                  {cook.note && <p className="whitespace-pre-line">{cook.note}</p>}
                </div>
                {cook.userId === user.id && <DeleteCookButton id={cook.id} />}
              </li>
            ))}
          </ul>
        )}
      </section>

      <section className="space-y-4">
        <div>
          <h2 className="text-2xl">{t.recipes.yourNotes}</h2>
          <p className="text-sm text-muted-foreground">{t.recipes.notesPrivate}</p>
        </div>
        <NoteForm recipeId={id} text={note?.text ?? ''} />
      </section>

      <section className="space-y-5">
        <h2 className="text-2xl">{t.recipes.comments}</h2>
        {comments.length === 0 ? (
          <p className="text-muted-foreground">{t.recipes.noComments}</p>
        ) : (
          <ul className="divide-y">
            {comments.map((comment) => (
              <li key={comment.id} className="flex items-start gap-2 py-4 first:pt-0">
                <div className="min-w-0 flex-1 space-y-1">
                  <p className="flex flex-wrap items-baseline gap-x-2">
                    <span className="font-medium">{comment.user.name}</span>
                    <time
                      dateTime={comment.createdAt.toISOString()}
                      className="text-[13px] text-muted-foreground"
                    >
                      {commentDate.format(comment.createdAt)}
                    </time>
                  </p>
                  <p className="whitespace-pre-line">{comment.text}</p>
                </div>
                {comment.userId === user.id && <DeleteCommentButton id={comment.id} />}
              </li>
            ))}
          </ul>
        )}
        <CommentForm recipeId={id} />
      </section>
    </RecipeView>
  )
}
