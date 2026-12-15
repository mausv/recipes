import Image from 'next/image'
import Link from 'next/link'
import type { getPublicRecipe } from '@/lib/public-links'
import { getT } from '@/lib/i18n-server'
import { RecipeBody } from './recipe-body'
import { ServingsProvider } from './servings-context'

const tagClass =
  'relative rounded-full bg-secondary px-2.5 py-1.5 leading-none text-secondary-foreground'

export async function RecipeView({
  recipe,
  imageSrc,
  linkTags,
  actions,
  children,
}: {
  recipe: NonNullable<ReturnType<typeof getPublicRecipe>>
  imageSrc: (imageId: string) => string
  linkTags: boolean
  actions?: React.ReactNode
  children?: React.ReactNode
}) {
  const t = await getT()
  return (
    <ServingsProvider baseServings={recipe.servings}>
      <article>
        {recipe.coverImage && (
          <Image
            src={imageSrc(recipe.coverImage.id)}
            alt=""
            width={recipe.coverImage.width}
            height={recipe.coverImage.height}
            unoptimized
            preload
            className="-mx-4 -mt-6 aspect-4/3 w-[calc(100%+2rem)] max-w-none bg-secondary object-cover md:mx-0 md:mt-0 md:aspect-auto md:max-h-[480px] md:w-full md:rounded-lg"
            style={{ objectPosition: `${recipe.coverFocusX}% ${recipe.coverFocusY}%` }}
          />
        )}

        <header className="mt-6 grid gap-y-3 md:mt-10">
          <h1 className="text-[40px] leading-[1.05] tracking-[-0.02em] text-balance md:text-[56px]">
            {recipe.title}
          </h1>
          {recipe.description && (
            <p className="max-w-[60ch] text-[17px] whitespace-pre-line text-muted-foreground">
              {recipe.description}
            </p>
          )}
          <div className="flex flex-wrap items-center gap-2 text-[13px] text-muted-foreground">
            <span className="mr-1">{t.recipes.by(recipe.createdBy.name)}</span>
            {recipe.tags.map((tag) =>
              linkTags ? (
                <Link
                  key={tag}
                  href={`/?tag=${encodeURIComponent(tag)}`}
                  className={`${tagClass} after:absolute after:-inset-y-2.5 hover:bg-[color-mix(in_oklch,var(--secondary),var(--foreground)_6%)]`}
                >
                  {tag}
                </Link>
              ) : (
                <span key={tag} className={tagClass}>
                  {tag}
                </span>
              )
            )}
          </div>
          {actions && (
            <div className="flex flex-wrap items-center gap-x-1 gap-y-2 pt-2">{actions}</div>
          )}
        </header>

        <RecipeBody
          baseServings={recipe.servings}
          lines={recipe.ingredients}
          nutrition={recipe.nutrition}
          steps={
            <section className="space-y-6">
              <h2 className="text-2xl">{t.recipes.steps}</h2>
              {recipe.steps.length === 0 && (
                <p className="text-muted-foreground">{t.recipes.noSteps}</p>
              )}
              <ol className="space-y-7">
                {recipe.steps.map((step, index) => (
                  <li
                    key={step.id}
                    className="grid grid-cols-[2.25rem_minmax(0,1fr)] items-baseline"
                  >
                    <span className="font-heading text-[28px] leading-none font-medium text-primary tabular-nums">
                      {index + 1}
                    </span>
                    <div className="space-y-4">
                      <p className="text-[17px] leading-[1.65] whitespace-pre-line">{step.text}</p>
                      {step.image && (
                        <Image
                          src={imageSrc(step.image.id)}
                          alt={t.recipes.step(index + 1)}
                          width={step.image.width}
                          height={step.image.height}
                          unoptimized
                          className="h-auto w-full max-w-md rounded-lg"
                        />
                      )}
                    </div>
                  </li>
                ))}
              </ol>
            </section>
          }
        >
          {children}
        </RecipeBody>
      </article>
    </ServingsProvider>
  )
}
