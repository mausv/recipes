import { TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { getActiveGroup } from '@/lib/active-group'
import { getT } from '@/lib/i18n-server'
import { listIngredients } from '@/lib/ingredients'
import { requireUser } from '@/lib/session'
import { getShoppingList } from '@/lib/shopping-list'
import { AddItemForm } from './add-item-form'
import { PantryList } from './pantry-list'
import { ShoppingList } from './shopping-list'
import { ShoppingTabs } from './shopping-tabs'

const tabClass =
  'flex-none px-0 py-1 font-heading text-2xl font-medium after:bg-primary group-data-horizontal/tabs:after:-bottom-0.5'

export default async function ShoppingPage({ searchParams }: PageProps<'/shopping'>) {
  const { tab } = await searchParams

  const user = await requireUser()
  const { id: groupId } = await getActiveGroup(user.id)
  const { needs, freeText, pantry } = getShoppingList(groupId, user.id)
  const library = listIngredients()
  const t = await getT()

  return (
    <div className="max-w-2xl">
      <h1 className="sr-only">{t.shopping.title}</h1>
      <ShoppingTabs defaultTab={tab === 'pantry' ? 'pantry' : 'list'}>
        <TabsList variant="line" className="gap-8 p-0 group-data-horizontal/tabs:h-auto">
          <TabsTrigger value="list" className={tabClass}>
            {t.shopping.toBuy}
          </TabsTrigger>
          <TabsTrigger value="pantry" className={tabClass}>
            {t.shopping.pantry}
          </TabsTrigger>
        </TabsList>
        <TabsContent value="list" className="space-y-8 pt-6 text-base">
          <AddItemForm library={library} />
          <ShoppingList needs={needs} freeText={freeText} />
        </TabsContent>
        <TabsContent value="pantry" className="pt-6 text-base">
          <PantryList items={pantry} library={library} />
        </TabsContent>
      </ShoppingTabs>
    </div>
  )
}
