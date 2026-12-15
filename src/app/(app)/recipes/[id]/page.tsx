import { Download, Pencil } from 'lucide-react'
import Link from 'next/link'
import { notFound } from 'next/navigation'
import { deleteRecipe } from '@/actions/recipes'
import { ConfirmDeleteButton } from '@/components/confirm-delete-button'
import { buttonVariants } from '@/components/ui/button'
import { dateFormatter } from '@/i18n/format'
import { listComments } from '@/lib/comments'
import { listGroups } from '@/lib/groups'
import { getLocale, getT } from '@/lib/i18n-server'
import { getNote } from '@/lib/notes'
import { getPublicToken, publicUrl } from '@/lib/public-links'
import { getRecipeWithNutrition, listRecipeShares } from '@/lib/recipes'
import { requireUser } from '@/lib/session'
import { AddToShoppingListButton } from './add-to-shopping-list'
import { CommentForm } from './comment-form'
import { CookButton } from './cook-button'
import { CopyButton } from './copy-button'
import { DeleteCommentButton } from './delete-comment-button'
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
  const commentDate = dateFormatter(await getLocale(), { dateStyle: 'medium', timeStyle: 'short' })
  const isOwner = recipe.createdById === user.id
  const comments = listComments(user.id, id)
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
