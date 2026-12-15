'use client'

import { CookingPot } from 'lucide-react'
import { useState, useTransition } from 'react'
import { toast } from 'sonner'
import { logCook } from '@/actions/cooks'
import { RatingInput } from '@/components/star-rating'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Textarea } from '@/components/ui/textarea'
import { useT, useTError } from '@/i18n/client'
import { localDate } from '@/lib/utils'

export function CookForm({ recipeId }: { recipeId: string }) {
  const t = useT()
  const [open, setOpen] = useState(false)
  const [closed, setClosed] = useState(false)

  if (!open) {
    return (
      <Button variant="outline" autoFocus={closed} onClick={() => setOpen(true)}>
        <CookingPot />
        {t.recipes.logCook}
      </Button>
    )
  }
  return (
    <CookEntryForm
      recipeId={recipeId}
      onClose={() => {
        setOpen(false)
        setClosed(true)
      }}
    />
  )
}

function focus(node: HTMLElement | null) {
  node?.focus()
}

function CookEntryForm({ recipeId, onClose }: { recipeId: string; onClose: () => void }) {
  const t = useT()
  const tError = useTError()
  const [today] = useState(() => localDate(new Date()))
  const [cookedOn, setCookedOn] = useState(today)
  const [rating, setRating] = useState<number | null>(null)
  const [note, setNote] = useState('')
  const [pending, startTransition] = useTransition()

  function submit(event: React.SubmitEvent<HTMLFormElement>) {
    event.preventDefault()
    startTransition(async () => {
      const result = await logCook({ recipeId, cookedOn, rating, note })
      if (result.error !== undefined) {
        toast.error(tError(result.error))
      } else {
        toast.success(t.recipes.cookLogged)
        onClose()
      }
    })
  }

  return (
    <form
      ref={focus}
      tabIndex={-1}
      aria-label={t.recipes.logCook}
      onSubmit={submit}
      className="space-y-5 rounded-lg bg-secondary/60 p-4 outline-none sm:p-5"
    >
      <div className="space-y-1.5">
        <Label htmlFor="cooked-on">{t.recipes.cookedOn}</Label>
        <Input
          id="cooked-on"
          type="date"
          required
          max={today}
          value={cookedOn}
          onChange={(e) => setCookedOn(e.target.value)}
          className="w-auto bg-background"
        />
      </div>
      <RatingInput value={rating} onChange={setRating} legend={t.recipes.optionalRating} />
      <div className="space-y-1.5">
        <Label htmlFor="cook-note">{t.recipes.cookNote}</Label>
        <Textarea
          id="cook-note"
          maxLength={200}
          placeholder={t.recipes.cookNotePlaceholder}
          value={note}
          onChange={(e) => setNote(e.target.value)}
          className="min-h-20 bg-background"
        />
      </div>
      <div className="flex gap-2">
        <Button type="submit" disabled={pending || !cookedOn}>
          {pending ? t.recipes.saving : t.recipes.saveCook}
        </Button>
        <Button type="button" variant="ghost" onClick={onClose}>
          {t.common.cancel}
        </Button>
      </div>
    </form>
  )
}
