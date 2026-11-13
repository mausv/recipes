'use client'

import { ShoppingCart } from 'lucide-react'
import { useRouter } from 'next/navigation'
import { useState, useTransition } from 'react'
import { toast } from 'sonner'
import { addRecipeToShoppingList } from '@/actions/shopping'
import { Button } from '@/components/ui/button'
import { Field, FieldError, FieldLabel } from '@/components/ui/field'
import { Input } from '@/components/ui/input'
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover'
import { useT, useTError } from '@/i18n/client'
import { roundServings } from '@/lib/scaling'
import { useServings } from './servings-context'

export function AddToShoppingListButton({ recipeId }: { recipeId: string }) {
  const router = useRouter()
  const t = useT()
  const tError = useTError()
  const { servings } = useServings()
  const [open, setOpen] = useState(false)
  const [draft, setDraft] = useState<string>()
  const [error, setError] = useState<string>()
  const [pending, startTransition] = useTransition()

  function toggle(next: boolean) {
    if (next) setDraft(undefined)
    setOpen(next)
  }

  function submit(event: React.SubmitEvent<HTMLFormElement>) {
    event.preventDefault()
    startTransition(async () => {
      const result = await addRecipeToShoppingList({
        recipeId,
        servings: draft === undefined ? servings : Number(draft),
      })
      if (result.error !== undefined) return setError(result.error)
      setError(undefined)
      setOpen(false)
      toast.success(t.recipes.addedItems(result.added), {
        action: { label: t.recipes.viewList, onClick: () => router.push('/shopping') },
      })
    })
  }

  return (
    <Popover open={open} onOpenChange={toggle}>
      <PopoverTrigger render={<Button variant="outline" />}>
        <ShoppingCart />
        {t.recipes.addToShoppingList}
      </PopoverTrigger>
      <PopoverContent align="end" className="w-60">
        <form onSubmit={submit} className="space-y-3">
          <Field>
            <FieldLabel htmlFor="shopping-servings">{t.recipes.servings}</FieldLabel>
            <Input
              id="shopping-servings"
              type="number"
              inputMode="decimal"
              min={0}
              step="any"
              value={draft ?? String(roundServings(servings))}
              onChange={(e) => setDraft(e.target.value)}
              required
            />
          </Field>
          <FieldError>{error && tError(error)}</FieldError>
          <Button type="submit" disabled={pending} className="w-full">
            {pending ? t.recipes.adding : t.recipes.addIngredients}
          </Button>
        </form>
      </PopoverContent>
    </Popover>
  )
}
