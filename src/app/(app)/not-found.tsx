import Link from 'next/link'
import { getT } from '@/lib/i18n-server'

export default async function NotFound() {
  const t = await getT()
  return (
    <div className="max-w-sm space-y-2 py-12">
      <h1 className="text-2xl">{t.common.notFound}</h1>
      <p className="text-muted-foreground">{t.common.notFoundHint}</p>
      <p>
        <Link href="/" className="text-primary underline underline-offset-4">
          {t.common.backToRecipes}
        </Link>
      </p>
    </div>
  )
}
