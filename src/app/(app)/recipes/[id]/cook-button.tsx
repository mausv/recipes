'use client'

import { CookingPot } from 'lucide-react'
import Link from 'next/link'
import { buttonVariants } from '@/components/ui/button'
import { useT } from '@/i18n/client'
import { useServings } from './servings-context'

export function CookButton({ recipeId }: { recipeId: string }) {
  const t = useT()
  const { servings, mode } = useServings()
  return (
    <Link
      href={`/recipes/${recipeId}/cook?servings=${servings}&mode=${mode}`}
      className={buttonVariants()}
    >
      <CookingPot />
      {t.cook.cook}
    </Link>
  )
}
