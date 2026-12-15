'use client'

import { Link2 } from 'lucide-react'
import Link from 'next/link'
import { useState, useTransition } from 'react'
import { importRecipeFromUrl } from '@/actions/recipe-import'
import { Button, buttonVariants } from '@/components/ui/button'
import { Field, FieldError, FieldLabel } from '@/components/ui/field'
import { Input } from '@/components/ui/input'
import { useT, useTError } from '@/i18n/client'
import type { IngredientWithUnits } from '@/lib/ingredients'
import type { ImportedRecipe } from '@/lib/recipe-import'
import { RecipeForm } from '../recipe-form'

export function ImportRecipe({ library }: { library: IngredientWithUnits[] }) {
  const t = useT()
  const tError = useTError()
  const [draft, setDraft] = useState<ImportedRecipe>()
  const [error, setError] = useState<string>()
  const [pending, startTransition] = useTransition()

  if (draft) return <RecipeForm library={library} draft={draft} />

  function submit(event: React.SubmitEvent<HTMLFormElement>) {
    event.preventDefault()
    const url = String(new FormData(event.currentTarget).get('url'))
    startTransition(async () => {
      const result = await importRecipeFromUrl(url)
      if (result.error !== undefined) return setError(result.error)
      setDraft(result.draft)
    })
  }

  return (
    <div className="max-w-2xl space-y-10">
      <div className="space-y-2">
        <h1 className="text-[32px] leading-tight tracking-[-0.01em]">{t.recipes.importTitle}</h1>
        <p className="text-muted-foreground">{t.recipes.importHint}</p>
      </div>
      <form onSubmit={submit} className="space-y-6">
        <Field>
          <FieldLabel htmlFor="url">{t.recipes.importLink}</FieldLabel>
          <Input
            id="url"
            name="url"
            type="url"
            inputMode="url"
            placeholder="https://"
            required
            aria-invalid={error ? true : undefined}
          />
          <FieldError>{error && tError(error)}</FieldError>
        </Field>
        <div className="flex items-center justify-end gap-1">
          <Link href="/" className={buttonVariants({ variant: 'ghost' })}>
            {t.common.cancel}
          </Link>
          <Button type="submit" disabled={pending}>
            <Link2 />
            {pending ? t.recipes.importing : t.recipes.import}
          </Button>
        </div>
      </form>
    </div>
  )
}
