'use client'

import { Star } from 'lucide-react'
import { useId } from 'react'
import { Button } from '@/components/ui/button'
import { useT } from '@/i18n/client'
import { cn } from '@/lib/utils'

const STARS = [1, 2, 3, 4, 5]

export function Stars({ rating, className }: { rating: number; className?: string }) {
  return (
    <span aria-hidden className={cn('inline-flex', className)}>
      {STARS.map((n) => (
        <Star
          key={n}
          className={cn(
            'size-[1em]',
            n <= Math.round(rating) ? 'fill-primary text-primary' : 'text-muted-foreground/40'
          )}
        />
      ))}
    </span>
  )
}

export function RatingInput({
  value,
  onChange,
  legend,
}: {
  value: number | null
  onChange: (value: number | null) => void
  legend: string
}) {
  const t = useT()
  const name = useId()
  return (
    <fieldset>
      <legend className="text-sm font-medium">{legend}</legend>
      <div className="mt-1 flex flex-wrap items-center gap-x-2">
        <div className="-ml-2 flex">
          {STARS.map((n) => (
            <label
              key={n}
              className="flex size-11 cursor-pointer items-center justify-center rounded-full has-focus-visible:ring-3 has-focus-visible:ring-ring/50"
            >
              <input
                type="radio"
                name={name}
                value={n}
                checked={value === n}
                onChange={() => onChange(n)}
                className="sr-only"
              />
              <Star
                aria-hidden
                className={cn(
                  'size-7 transition-colors',
                  value !== null && n <= value
                    ? 'fill-primary text-primary'
                    : 'text-muted-foreground/50 hover:text-primary'
                )}
              />
              <span className="sr-only">{t.recipes.stars(n)}</span>
            </label>
          ))}
        </div>
        {value !== null && (
          <Button type="button" variant="ghost" size="sm" onClick={() => onChange(null)}>
            {t.recipes.clearRating}
          </Button>
        )}
      </div>
    </fieldset>
  )
}
