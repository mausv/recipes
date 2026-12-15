import type { Metadata } from 'next'
import { notFound } from 'next/navigation'
import { getPublicRecipe, publicImageUrl } from '@/lib/public-links'
import { RecipeView } from '../../../(app)/recipes/[id]/recipe-view'

export async function generateMetadata({ params }: PageProps<'/s/[token]'>): Promise<Metadata> {
  const { token } = await params
  const recipe = getPublicRecipe(token)
  if (!recipe) notFound()
  const description = recipe.description || undefined
  return {
    title: recipe.title,
    description,
    openGraph: {
      title: recipe.title,
      description,
      images: recipe.coverImage
        ? new URL(publicImageUrl(token, recipe.coverImage.id), process.env.BETTER_AUTH_URL).href
        : undefined,
    },
    robots: { index: false, follow: false },
    referrer: 'no-referrer',
  }
}

export default async function PublicRecipePage({ params }: PageProps<'/s/[token]'>) {
  const { token } = await params
  const recipe = getPublicRecipe(token)
  if (!recipe) notFound()
  return (
    <RecipeView
      recipe={recipe}
      imageSrc={(imageId) => publicImageUrl(token, imageId)}
      linkTags={false}
    />
  )
}
