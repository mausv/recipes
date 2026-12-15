'use client'

import { Trash2 } from 'lucide-react'
import { useTransition } from 'react'
import { toast } from 'sonner'
import { deleteCook } from '@/actions/cooks'
import { Button } from '@/components/ui/button'
import { useT, useTError } from '@/i18n/client'

export function DeleteCookButton({ id }: { id: string }) {
  const t = useT()
  const tError = useTError()
  const [pending, startTransition] = useTransition()

  function remove() {
    startTransition(async () => {
      const result = await deleteCook(id)
      if (result.error !== undefined) toast.error(tError(result.error))
    })
  }

  return (
    <Button
      variant="ghost"
      size="icon-sm"
      aria-label={t.recipes.deleteCook}
      disabled={pending}
      onClick={remove}
    >
      <Trash2 />
    </Button>
  )
}
