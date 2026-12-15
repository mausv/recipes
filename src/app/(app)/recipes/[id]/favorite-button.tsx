'use client'

import { Heart } from 'lucide-react'
import { useOptimistic, useTransition } from 'react'
import { toast } from 'sonner'
import { setFavorite } from '@/actions/favorites'
import { Button } from '@/components/ui/button'
import { useT, useTError } from '@/i18n/client'
import { cn } from '@/lib/utils'

export function FavoriteButton({ recipeId, favorite }: { recipeId: string; favorite: boolean }) {
  const t = useT()
  const tError = useTError()
  const [shown, setShown] = useOptimistic(favorite)
  const [, startTransition] = useTransition()

  function toggle() {
    startTransition(async () => {
      setShown(!shown)
      const result = await setFavorite(recipeId, !shown)
      if (result.error !== undefined) toast.error(tError(result.error))
    })
  }

  return (
    <Button variant="ghost" aria-pressed={shown} onClick={toggle}>
      <Heart className={cn('transition-colors', shown && 'fill-primary text-primary')} />
      {t.recipes.favorite}
    </Button>
  )
}
