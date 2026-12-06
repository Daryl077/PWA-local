import type { Id, IsoDate } from '../contracts/common'
import type { Lot, Product } from '../contracts/entities'
import type { InventoryService } from '../contracts/services'
import { createInventoryFake } from '../features/inventory'
import { todayInLaPaz } from '../shared/dates'

export function shiftIsoDays(isoDate: IsoDate, days: number): IsoDate {
  const parts = isoDate.split('-')
  const date = new Date(Date.UTC(Number(parts[0]), Number(parts[1]) - 1, Number(parts[2]) + days))
  const y = date.getUTCFullYear()
  const m = String(date.getUTCMonth() + 1).padStart(2, '0')
  const d = String(date.getUTCDate()).padStart(2, '0')
  return `${y}-${m}-${d}`
}

export const DEMO_CATEGORIES = [
  { id: 'cat-cervezas', name: 'Cervezas', expiryAlertDays: 15 },
  { id: 'cat-licores', name: 'Licores y Singanis', expiryAlertDays: 30 },
] as const

export const DEMO_PRODUCTS: Product[] = [
  { id: 'prod-1', name: 'Cerveza Paceña 620 ml', categoryId: 'cat-cervezas', priceCents: 1500, costCents: 1000, minStock: 12, isFavorite: true, active: true },
  { id: 'prod-2', name: 'Singani Los Parrales 750 ml', categoryId: 'cat-licores', priceCents: 6500, costCents: 4500, minStock: 5, isFavorite: true, active: true },
  { id: 'prod-3', name: 'Fernet Branca 750 ml', categoryId: 'cat-licores', priceCents: 9000, costCents: 7000, minStock: 3, isFavorite: true, active: true },
  { id: 'prod-4', name: 'Ron Flor de Caña 4 Años 750 ml', categoryId: 'cat-licores', priceCents: 7500, costCents: 5200, minStock: 4, isFavorite: false, active: true },
  { id: 'prod-5', name: 'Vino Kohlberg Tinto 750 ml', categoryId: 'cat-licores', priceCents: 4000, costCents: 2800, minStock: 6, isFavorite: false, active: true },
]

export interface DemoInventoryBundle {
  inventoryService: InventoryService
  products: Product[]
  today: IsoDate
  loadLots: (productId: Id) => Promise<Lot[]>
}

export async function createDemoInventory(
  today: IsoDate = todayInLaPaz(),
  userId: Id = 'demo-owner',
): Promise<DemoInventoryBundle> {
  const inventoryService = createInventoryFake()

  for (const cat of DEMO_CATEGORIES) {
    await inventoryService.createCategory(cat)
  }

  const products: Product[] = []
  for (const p of DEMO_PRODUCTS) {
    const res = await inventoryService.createProduct(p)
    products.push(res.ok ? res.value : p)
  }

  const demoLotsInputs = [
    { productId: 'prod-1', quantity: 8, expiryDate: shiftIsoDays(today, 10), unitCostCents: 1000, userId },
    { productId: 'prod-1', quantity: 24, expiryDate: shiftIsoDays(today, 60), unitCostCents: 1000, userId },
    { productId: 'prod-5', quantity: 3, expiryDate: shiftIsoDays(today, -5), unitCostCents: 2800, userId, acceptExpired: true },
    { productId: 'prod-2', quantity: 10, expiryDate: shiftIsoDays(today, 180), unitCostCents: 4500, userId },
    { productId: 'prod-3', quantity: 6, expiryDate: shiftIsoDays(today, 365), unitCostCents: 7000, userId },
    { productId: 'prod-4', quantity: 5, expiryDate: shiftIsoDays(today, 240), unitCostCents: 5200, userId },
  ]

  const lots: Lot[] = []
  for (const lotInput of demoLotsInputs) {
    const res = await inventoryService.receiveLot(lotInput)
    if (res.ok) lots.push(res.value)
  }

  const originalReceiveLot = inventoryService.receiveLot.bind(inventoryService)
  inventoryService.receiveLot = async (input) => {
    const result = await originalReceiveLot(input)
    if (result.ok) lots.unshift(result.value)
    return result
  }

  const loadLots = async (productId: Id): Promise<Lot[]> =>
    lots.filter((lot) => lot.productId === productId)

  return { inventoryService, products, today, loadLots }
}

let cachedDemoBundle: Promise<DemoInventoryBundle> | null = null

export function getSharedDemoBundle(): Promise<DemoInventoryBundle> {
  if (!cachedDemoBundle) {
    cachedDemoBundle = createDemoInventory()
  }
  return cachedDemoBundle
}

export function resetSharedDemoBundle(): void {
  cachedDemoBundle = null
}
