import { AppIcon } from '@/components/app-icon'
import { getT } from '@/lib/i18n-server'

export default async function NotFound() {
  const t = await getT()
  return (
    <main className="flex flex-1 items-center justify-center px-4 py-12">
      <div className="w-full max-w-sm space-y-10">
        <p className="flex items-center gap-3 font-heading text-[32px] leading-none font-medium">
          <AppIcon className="size-10" />
          {t.common.appName}
        </p>
        <div className="space-y-2">
          <h1 className="text-2xl">{t.common.notFound}</h1>
          <p className="text-muted-foreground">{t.common.notFoundHint}</p>
        </div>
      </div>
    </main>
  )
}
