import { useEffect, useState } from 'react'

import type { AppError, IsoDate } from '../../../contracts/common'
import type { AuthService, InventoryService, ProductView } from '../../../contracts/services'
import { CategoryScreen } from './CategoryScreen'
import { ComboScreen } from './ComboScreen'
import { ExpirationAlerts } from './ExpirationAlerts'
import { LotScreen } from './LotScreen'
import { ProductScreen } from './ProductScreen'

type Tab = 'products' | 'lots' | 'categories' | 'expirations' | 'combos'
type TabItem = { id: Tab; label: string }

type Props = { inventoryService: InventoryService; auth: AuthService; today: IsoDate }

function availableTabs(auth: AuthService): TabItem[] {
  const tabs: TabItem[] = []
  if (auth.can('view_stock') || auth.can('manage_products')) tabs.push({ id: 'products', label: 'Productos' })
  if (auth.can('view_stock')) tabs.push({ id: 'lots', label: 'Lotes' })
  if (auth.can('manage_categories')) tabs.push({ id: 'categories', label: 'Categorías' })
  if (auth.can('view_costs')) tabs.push({ id: 'expirations', label: 'Vencimientos' })
  if (auth.can('manage_products')) tabs.push({ id: 'combos', label: 'Combos' })
  return tabs
}

function InventoryTabPanel({ tab, inventoryService, auth, today, products }: {
  tab: Tab | undefined
  inventoryService: InventoryService
  auth: AuthService
  today: IsoDate
  products: ProductView[]
}) {
  return <>
    {tab === 'products' ? <ProductScreen inventoryService={inventoryService} auth={auth} /> : null}
    {tab === 'combos' ? <ComboScreen inventoryService={inventoryService} auth={auth} today={today} /> : null}
    {tab === 'lots' ? <LotScreen inventoryService={inventoryService} auth={auth} products={products}
      today={today} loadLots={(productId) => inventoryService.listLots(productId)} /> : null}
    {tab === 'categories' ? <CategoryScreen inventoryService={inventoryService} auth={auth} /> : null}
    {tab === 'expirations' ? <ExpirationAlerts inventoryService={inventoryService} auth={auth} today={today} /> : null}
  </>
}

export function InventoryScreen({ inventoryService, auth, today }: Props) {
  const tabs = availableTabs(auth)
  const [activeTab, setActiveTab] = useState<Tab | null>(null)
  const selectedTab = tabs.find((tab) => tab.id === activeTab) ?? tabs[0]
  const [products, setProducts] = useState<ProductView[]>([])
  const [loadError, setLoadError] = useState<AppError | null>(null)

  useEffect(() => {
    if (selectedTab?.id !== 'lots') return

    let active = true
    void inventoryService.listProducts().then((items) => {
      if (active) setProducts(items)
    }).catch(() => {
      if (active) setLoadError({
        code: 'INVENTORY_LOAD_FAILED',
        what: 'No se pudieron cargar los productos.',
        why: 'El dispositivo no respondió al consultar el catálogo.',
        how: 'Revisa el espacio disponible y vuelve a intentarlo.',
      })
    })
    return () => { active = false }
  }, [inventoryService, selectedTab?.id])

  return (
    <div className="flex-1 px-4 pt-6 pb-24 md:px-8 md:pt-8 md:pb-8">
      {tabs.length === 0 ? <p role="alert" className="rounded-lg bg-red-50 p-4 text-red-800">No tienes permisos para consultar el inventario.</p> : <>
        <nav role="tablist" aria-label="Secciones del inventario" className="mb-6 flex gap-2 overflow-x-auto border-b border-stone-200">
          {tabs.map((tab) => <button key={tab.id} type="button" role="tab" aria-selected={(selectedTab?.id === tab.id)}
            className={`min-h-11 shrink-0 border-b-2 px-4 font-medium ${selectedTab?.id === tab.id ? 'border-amber-600 text-amber-800' : 'border-transparent text-stone-600'}`}
            onClick={() => setActiveTab(tab.id)}>{tab.label}</button>)}
        </nav>
        {loadError ? <p role="alert" className="mb-4 rounded-lg bg-red-50 p-3 text-sm text-red-800">{loadError.what} {loadError.why} {loadError.how}</p> : null}
        <InventoryTabPanel tab={selectedTab?.id} inventoryService={inventoryService} auth={auth} today={today} products={products} />
      </>}
    </div>
  )
}
