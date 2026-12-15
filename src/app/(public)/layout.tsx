import { AppIcon } from '@/components/app-icon'
import { getT } from '@/lib/i18n-server'

export default async function PublicLayout({ children }: LayoutProps<'/'>) {
  const t = await getT()
  return (
    <>
      <header className="border-b bg-background">
        <div className="mx-auto flex h-14 max-w-[1040px] items-center px-4 md:px-6">
          <p className="flex items-center gap-2 font-heading text-[22px] leading-none font-medium">
            <AppIcon className="size-7" />
            {t.common.appName}
          </p>
        </div>
      </header>
      <main className="mx-auto w-full max-w-[1040px] flex-1 px-4 pt-6 pb-16 md:px-6 md:pt-10">
        {children}
      </main>
    </>
  )
}
