'use client'

import { Link2, Share2 } from 'lucide-react'
import { useRef, useState, useTransition } from 'react'
import { toast } from 'sonner'
import { createPublicLink, revokePublicLink, shareRecipe, unshareRecipe } from '@/actions/recipes'
import { Button } from '@/components/ui/button'
import { Checkbox } from '@/components/ui/checkbox'
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import { Field, FieldLabel } from '@/components/ui/field'
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover'
import { Separator } from '@/components/ui/separator'
import { useT, useTError } from '@/i18n/client'
import { CopyBlock } from '../../settings/connect-claude-card'

export function ShareButton({
  recipeId,
  groups,
  publicUrl,
}: {
  recipeId: string
  groups: { id: string; name: string; shared: boolean }[]
  publicUrl: string | null
}) {
  const t = useT()
  const tError = useTError()
  const [shared, setShared] = useState(
    () => new Set(groups.filter((g) => g.shared).map((g) => g.id))
  )
  const [url, setUrl] = useState(publicUrl)
  const [confirming, setConfirming] = useState(false)
  const [pending, startTransition] = useTransition()
  const [linkPending, startLinkTransition] = useTransition()
  const focusCopy = useRef(false)
  const createButton = useRef<HTMLButtonElement>(null)

  function toggle(groupId: string, checked: boolean) {
    startTransition(async () => {
      const action = checked ? shareRecipe : unshareRecipe
      const result = await action(recipeId, groupId)
      if (result.error !== undefined) {
        toast.error(tError(result.error))
        return
      }
      setShared((current) => {
        const next = new Set(current)
        if (checked) next.add(groupId)
        else next.delete(groupId)
        return next
      })
    })
  }

  function createLink() {
    startLinkTransition(async () => {
      const result = await createPublicLink(recipeId)
      if (result.error !== undefined) return void toast.error(tError(result.error))
      focusCopy.current = true
      setUrl(result.url)
    })
  }

  function revokeLink() {
    startLinkTransition(async () => {
      const result = await revokePublicLink(recipeId)
      setConfirming(false)
      if (result.error !== undefined) toast.error(tError(result.error))
      else setUrl(null)
    })
  }

  function focusCopyButton(node: HTMLDivElement | null) {
    if (!node || !focusCopy.current) return
    focusCopy.current = false
    node.querySelector('button')?.focus()
  }

  return (
    <Popover>
      <PopoverTrigger render={<Button variant="ghost" />}>
        <Share2 />
        {t.recipes.share}
      </PopoverTrigger>
      <PopoverContent align="end" className="w-80 space-y-3">
        <p className="text-sm text-muted-foreground">{t.recipes.shareHint}</p>
        {groups.map((g) => (
          <Field key={g.id} orientation="horizontal">
            <Checkbox
              id={`share-${g.id}`}
              checked={shared.has(g.id)}
              disabled={pending}
              onCheckedChange={(checked) => toggle(g.id, checked)}
            />
            <FieldLabel htmlFor={`share-${g.id}`}>{g.name}</FieldLabel>
          </Field>
        ))}
        <Separator />
        <p className="text-sm text-muted-foreground">{t.recipes.publicLinkHint}</p>
        {url ? (
          <div ref={focusCopyButton} className="space-y-3">
            <CopyBlock label={t.recipes.publicLink} text={url} />
            <Button
              variant="ghost"
              size="sm"
              aria-haspopup="dialog"
              className="text-destructive hover:bg-destructive/10 hover:text-destructive"
              onClick={() => setConfirming(true)}
            >
              {t.recipes.revokePublicLink}
            </Button>
          </div>
        ) : (
          <Button
            ref={createButton}
            variant="outline"
            size="sm"
            disabled={linkPending}
            onClick={createLink}
          >
            <Link2 />
            {linkPending ? t.common.creating : t.recipes.createPublicLink}
          </Button>
        )}
        <Dialog open={confirming} onOpenChange={setConfirming}>
          <DialogContent finalFocus={() => createButton.current ?? true}>
            <DialogHeader>
              <DialogTitle>{t.recipes.revokePublicLinkTitle}</DialogTitle>
              <DialogDescription>{t.recipes.revokePublicLinkDescription}</DialogDescription>
            </DialogHeader>
            <DialogFooter>
              <DialogClose render={<Button variant="outline" />}>{t.common.cancel}</DialogClose>
              <Button variant="destructive" onClick={revokeLink} disabled={linkPending}>
                {linkPending ? t.recipes.revoking : t.recipes.revokePublicLink}
              </Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>
      </PopoverContent>
    </Popover>
  )
}
