import { z } from 'zod'
import type { Id } from '../../../contracts/common'

const idSchema = z.string().min(1)
const nonnegativeIntegerSchema = z.number().int().nonnegative()
const positiveIntegerSchema = z.number().int().positive()
const isoDateSchema = z.string().refine(isRealIsoDate, 'Debe ser una fecha real YYYY-MM-DD.')

const userSchema = z.object({
  id: idSchema,
  name: z.string(),
  role: z.enum(['owner', 'seller'] as const),
  active: z.boolean(),
})

const categorySchema = z.object({
  id: idSchema,
  name: z.string(),
  expiryAlertDays: nonnegativeIntegerSchema,
})

const productSchema = z.object({
  id: idSchema,
  name: z.string(),
  categoryId: idSchema,
  priceCents: nonnegativeIntegerSchema,
  costCents: nonnegativeIntegerSchema,
  minStock: nonnegativeIntegerSchema,
  isFavorite: z.boolean(),
  active: z.boolean(),
})

const lotSchema = z.object({
  id: idSchema,
  productId: idSchema,
  expiryDate: isoDateSchema,
  unitCostCents: nonnegativeIntegerSchema,
  receivedAt: z.string().datetime(),
})

const stockMovementSchema = z.discriminatedUnion('type', [
  z.object({
    type: z.literal('receipt'),
    id: idSchema,
    productId: idSchema,
    lotId: idSchema,
    occurredAt: z.string().datetime(),
    userId: idSchema,
    quantity: positiveIntegerSchema,
  }),
  z.object({
    type: z.literal('sale'),
    id: idSchema,
    productId: idSchema,
    lotId: idSchema,
    occurredAt: z.string().datetime(),
    userId: idSchema,
    quantity: positiveIntegerSchema,
    saleId: idSchema,
  }),
  z.object({
    type: z.literal('waste'),
    id: idSchema,
    productId: idSchema,
    lotId: idSchema,
    occurredAt: z.string().datetime(),
    userId: idSchema,
    quantity: positiveIntegerSchema,
    reason: z.enum(['expired', 'broken', 'other'] as const),
    lossCents: nonnegativeIntegerSchema,
  }),
  z.object({
    type: z.literal('adjustment'),
    id: idSchema,
    productId: idSchema,
    lotId: idSchema,
    occurredAt: z.string().datetime(),
    userId: idSchema,
    delta: z.number().int().refine((value) => value !== 0),
    reason: z.string(),
  }),
])

const legacyPaymentSchema = z.discriminatedUnion('type', [
  z.object({
    type: z.literal('cash'),
    receivedCents: nonnegativeIntegerSchema,
    changeCents: nonnegativeIntegerSchema,
  }),
  z.object({
    type: z.literal('qr'),
    receiptConfirmed: z.literal(true),
  }),
])

const legacyCreditPaymentSchema = z.discriminatedUnion('type', [
  z.object({
    type: z.literal('cash'),
    receivedCents: nonnegativeIntegerSchema,
    changeCents: nonnegativeIntegerSchema,
  }),
  z.object({ type: z.literal('qr'), receiptConfirmed: z.literal(true) }),
  z.object({
    type: z.literal('credit'),
    customerId: idSchema,
    dueDate: isoDateSchema,
  }),
])

const currentPaymentSchema = z.discriminatedUnion('type', [
  z.object({ type: z.literal('cash'), receivedCents: nonnegativeIntegerSchema, changeCents: nonnegativeIntegerSchema }),
  z.object({ type: z.literal('qr'), receiptConfirmed: z.literal(true) }),
])

const legacySaleLineSchema = z.object({
  productId: idSchema,
  lotId: idSchema,
  quantity: positiveIntegerSchema,
  unitPriceCents: nonnegativeIntegerSchema,
  unitCostCents: nonnegativeIntegerSchema,
})

const currentSaleLineSchema = z.discriminatedUnion('type', [
  z.object({ type: z.literal('product'), productId: idSchema, lotId: idSchema, quantity: positiveIntegerSchema, unitPriceCents: nonnegativeIntegerSchema, unitCostCents: nonnegativeIntegerSchema, stockMovementIds: z.array(idSchema) }),
  z.object({ type: z.literal('presentation'), presentationId: idSchema, productId: idSchema, quantity: positiveIntegerSchema, unitsPerPresentation: positiveIntegerSchema.refine((value) => value >= 2), unitPriceCents: nonnegativeIntegerSchema, stockMovementIds: z.array(idSchema) }),
  z.object({ type: z.literal('combo'), comboId: idSchema, quantity: positiveIntegerSchema, unitPriceCents: nonnegativeIntegerSchema, components: z.array(z.object({ productId: idSchema, quantity: positiveIntegerSchema, normalUnitPriceCents: nonnegativeIntegerSchema.optional() })), stockMovementIds: z.array(idSchema) }),
])

const currentSaleSchema = z.object({
  id: idSchema,
  cashSessionId: idSchema,
  sellerId: idSchema,
  lines: z.array(currentSaleLineSchema),
  totalCents: nonnegativeIntegerSchema,
  payment: currentPaymentSchema,
  createdAt: z.string().datetime(),
})

const oldSaleSchema = z.object({
  id: idSchema,
  cashSessionId: idSchema,
  sellerId: idSchema,
  lines: z.array(legacySaleLineSchema),
  totalCents: nonnegativeIntegerSchema,
  payment: legacyCreditPaymentSchema,
  createdAt: z.string().datetime(),
})

const legacySaleSchema = oldSaleSchema.extend({ payment: legacyPaymentSchema })

const cashClosingSchema = z.object({
  countedCents: nonnegativeIntegerSchema,
  expectedCents: nonnegativeIntegerSchema,
  differenceCents: z.number().int(),
  explanation: z.string(),
})

const cashSessionSchema = z.object({
  id: idSchema,
  sellerId: idSchema,
  openedAt: z.string().datetime(),
  openingFloatCents: nonnegativeIntegerSchema,
  closedAt: z.string().datetime().optional(),
  closing: cashClosingSchema.optional(),
})

const cashExpenseSchema = z.object({
  id: idSchema,
  cashSessionId: idSchema,
  amountCents: positiveIntegerSchema,
  description: z.string(),
  createdAt: z.string().datetime(),
})

const settingSchema = z.object({
  id: idSchema,
  value: z.unknown(),
})

const supplierSchema = z.object({
  id: idSchema,
  name: z.string(),
  phone: z.string(),
  orderChannel: z.string(),
  notes: z.string(),
  active: z.boolean(),
})

const purchaseLineSchema = z.object({
  productId: idSchema,
  lotId: idSchema,
  quantity: positiveIntegerSchema,
  unitCostCents: nonnegativeIntegerSchema,
  lineTotalCents: nonnegativeIntegerSchema.optional(),
  expiryDate: isoDateSchema,
  presentationId: idSchema.optional(),
  presentationName: z.string().optional(),
  packageQuantity: positiveIntegerSchema.optional(),
  unitsPerPresentation: positiveIntegerSchema.refine((value) => value >= 2).optional(),
})

const purchaseSchema = z.object({
  id: idSchema,
  supplierId: idSchema,
  paymentTerm: z.enum(['cash', 'credit'] as const),
  dueDate: isoDateSchema.optional(),
  lines: z.array(purchaseLineSchema),
  totalCents: nonnegativeIntegerSchema,
  paidCents: nonnegativeIntegerSchema,
  notes: z.string(),
  userId: idSchema,
  createdAt: z.string().datetime(),
})

const supplierPaymentSchema = z.object({
  id: idSchema,
  purchaseId: idSchema,
  supplierId: idSchema,
  amountCents: positiveIntegerSchema,
  note: z.string(),
  userId: idSchema,
  paidAt: z.string().datetime(),
})

const presentationSchema = z.object({ id: idSchema, productId: idSchema, name: z.string().min(1), unitsPerPresentation: positiveIntegerSchema.refine((value) => value >= 2), priceCents: nonnegativeIntegerSchema, active: z.boolean() })
const comboSchema = z.object({ id: idSchema, name: z.string().min(1), priceCents: nonnegativeIntegerSchema, active: z.boolean(), components: z.array(z.object({ productId: idSchema, quantity: positiveIntegerSchema })).min(1) })
const productImageSchema = z.object({ id: idSchema, productId: idSchema, mimeType: z.literal('image/jpeg'), dataBase64: z.string().min(4).regex(/^(?:[A-Za-z0-9+/]{4})*(?:[A-Za-z0-9+/]{2}==|[A-Za-z0-9+/]{3}=)?$/, 'La imagen debe estar codificada en base64.'), createdAt: z.string().datetime() })

const customerSchema = z.object({
  id: idSchema,
  name: z.string(),
  phone: z.string(),
  creditLimitCents: nonnegativeIntegerSchema,
  creditDays: nonnegativeIntegerSchema,
  active: z.boolean(),
})

const customerPaymentSchema = z.object({
  id: idSchema,
  customerId: idSchema,
  saleId: idSchema.optional(),
  amountCents: positiveIntegerSchema,
  method: z.enum(['cash', 'qr'] as const),
  paidAt: z.string().datetime(),
  userId: idSchema,
})

const backupBaseSchema = z.object({
  exportedAt: z.string().datetime(),
  users: z.array(userSchema),
  categories: z.array(categorySchema),
  products: z.array(productSchema),
  lots: z.array(lotSchema),
  stockMovements: z.array(stockMovementSchema),
  cashSessions: z.array(cashSessionSchema),
  cashExpenses: z.array(cashExpenseSchema),
  settings: z.array(settingSchema),
  suppliers: z.array(supplierSchema),
  purchases: z.array(purchaseSchema),
  supplierPayments: z.array(supplierPaymentSchema),
})

const backupV1Schema = backupBaseSchema.extend({
  version: z.literal(1),
  sales: z.array(legacySaleSchema),
})

const backupV2Schema = backupBaseSchema.extend({
  version: z.literal(2),
  sales: z.array(oldSaleSchema),
  customers: z.array(customerSchema),
  customerPayments: z.array(customerPaymentSchema),
})

const backupV3Schema = backupBaseSchema.extend({
  version: z.literal(3),
  sales: z.array(currentSaleSchema),
  presentations: z.array(presentationSchema),
  combos: z.array(comboSchema),
  productImages: z.array(productImageSchema),
})

const backupPayloadSchema = z.discriminatedUnion('version', [backupV1Schema, backupV2Schema, backupV3Schema])

export type BackupData = z.infer<typeof backupPayloadSchema>
export type CurrentBackupData = z.infer<typeof backupV3Schema>

export const backupSchema = backupPayloadSchema.superRefine((backup, context) => {
  if (backup.version === 2 && (backup.customers.length > 0 || backup.customerPayments.length > 0 || backup.sales.some((sale) => sale.payment.type === 'credit'))) {
    context.addIssue({ code: 'custom', message: 'El respaldo contiene cuentas de clientes que ya no se pueden restaurar; conserva ese archivo para consulta.' })
  }
  for (const message of validateBackupIntegrity(backup)) {
    context.addIssue({ code: 'custom', message })
  }
})

export function validateBackupIntegrity(backup: BackupData): string[] {
  return [
    ...duplicateIdIssues(backup),
    ...productAndLotIssues(backup),
    ...movementIssues(backup),
    ...sessionAndExpenseIssues(backup),
    ...saleIssues(backup),
    ...purchaseIssues(backup),
    ...paymentIssues(backup),
  ]
}

function duplicateIdIssues(backup: BackupData): string[] {
  const issues: string[] = []
  for (const values of Object.values(backup)) {
    if (!Array.isArray(values)) continue
    // Cada colección corresponde a una tabla SQLite independiente; la unicidad es por colección.
    const seen = new Set<string>()
    for (const value of values) {
      if (!value || typeof value !== 'object' || !('id' in value)) continue
      const id = value.id
      if (typeof id !== 'string') continue
      if (seen.has(id)) issues.push(`El identificador "${id}" se repite en el respaldo.`)
      seen.add(id)
    }
  }

  if (backup.users.filter((user) => user.role === 'owner' && user.active).length > 1) {
    issues.push('El respaldo contiene más de un Dueño activo.')
  }
  return issues
}

function productAndLotIssues(backup: BackupData): string[] {
  const issues: string[] = []
  const categories = new Set(backup.categories.map((category) => category.id))
  const products = new Map(backup.products.map((product) => [product.id, product]))
  for (const product of backup.products) {
    if (!categories.has(product.categoryId)) {
      issues.push(`El producto "${product.id}" referencia una categoría inexistente.`)
    }
  }
  for (const lot of backup.lots) {
    if (!products.has(lot.productId)) issues.push(`El lote "${lot.id}" referencia un producto inexistente.`)
  }
  if (backup.version === 3) issues.push(...newProductEntityIssues(backup, products))
  return issues
}

function newProductEntityIssues(
  backup: Extract<BackupData, { version: 3 }>,
  products: Map<string, z.infer<typeof productSchema>>,
): string[] {
  const issues: string[] = []
  for (const presentation of backup.presentations) {
    if (!products.has(presentation.productId)) issues.push(`La presentación "${presentation.id}" referencia un producto inexistente.`)
  }
  for (const combo of backup.combos) {
    for (const component of combo.components) {
      if (!products.has(component.productId)) issues.push(`El combo "${combo.id}" referencia un producto inexistente.`)
    }
  }
  for (const image of backup.productImages) {
    if (!products.has(image.productId)) issues.push(`La imagen "${image.id}" referencia un producto inexistente.`)
  }
  return issues
}

function movementIssues(backup: BackupData): string[] {
  const issues: string[] = []
  const products = new Set(backup.products.map((product) => product.id))
  const lots = new Map(backup.lots.map((lot) => [lot.id, lot]))
  const users = new Set(backup.users.map((user) => user.id))
  const sales = new Set(backup.sales.map((sale) => sale.id))

  for (const movement of backup.stockMovements) {
    if (!products.has(movement.productId)) {
      issues.push(`El movimiento "${movement.id}" referencia un producto inexistente.`)
    }
    const lot = lots.get(movement.lotId)
    if (!lot || lot.productId !== movement.productId) {
      issues.push(`El movimiento "${movement.id}" referencia un lote inexistente o de otro producto.`)
    }
    if (!users.has(movement.userId)) issues.push(`El movimiento "${movement.id}" referencia un usuario inexistente.`)
    if (movement.type === 'sale' && !sales.has(movement.saleId)) {
      issues.push(`El movimiento "${movement.id}" referencia una venta inexistente.`)
    }
  }
  return issues
}

function sessionAndExpenseIssues(backup: BackupData): string[] {
  const users = new Set(backup.users.map((user) => user.id))
  const sessions = new Set(backup.cashSessions.map((session) => session.id))
  const issues: string[] = []
  for (const session of backup.cashSessions) {
    if (!users.has(session.sellerId)) issues.push(`La sesión "${session.id}" referencia un usuario inexistente.`)
  }
  for (const expense of backup.cashExpenses) {
    if (!sessions.has(expense.cashSessionId)) {
      issues.push(`El gasto "${expense.id}" referencia una sesión inexistente.`)
    }
  }
  return issues
}

function saleIssues(backup: BackupData): string[] {
  const issues: string[] = []
  const products = new Set(backup.products.map((product) => product.id))
  const lots = new Map(backup.lots.map((lot) => [lot.id, lot]))
  const sessions = new Map(backup.cashSessions.map((session) => [session.id, session]))
  const users = new Set(backup.users.map((user) => user.id))

  for (const sale of backup.sales) {
    const session = sessions.get(sale.cashSessionId)
    if (!session) issues.push(`La venta "${sale.id}" referencia una sesión inexistente.`)
    else if (session.sellerId !== sale.sellerId) {
      issues.push(`La venta "${sale.id}" no pertenece al vendedor de su sesión.`)
    }
    if (!users.has(sale.sellerId)) issues.push(`La venta "${sale.id}" referencia un usuario inexistente.`)
    if (sale.lines.reduce((sum, line) => sum + line.quantity * line.unitPriceCents, 0) !== sale.totalCents) {
      issues.push(`El total de la venta "${sale.id}" no coincide con sus líneas.`)
    }
    issues.push(...saleLineReferenceIssues(sale, products, lots))
  }
  return issues
}

function saleLineReferenceIssues(
  sale: BackupData['sales'][number],
  products: Set<string>,
  lots: Map<string, BackupData['lots'][number]>,
): string[] {
  const issues: string[] = []
  for (const line of sale.lines) {
    if ('type' in line && line.type === 'combo') {
      for (const component of line.components) {
        if (!products.has(component.productId)) issues.push(`La venta "${sale.id}" referencia un producto inexistente.`)
      }
      continue
    }
    if (!products.has(line.productId)) issues.push(`La venta "${sale.id}" referencia un producto inexistente.`)
    if (!('lotId' in line)) continue
    const lot = lots.get(line.lotId)
    if (!lot || lot.productId !== line.productId) {
      issues.push(`La venta "${sale.id}" referencia un lote inexistente o de otro producto.`)
    }
  }
  return issues
}

type BackupPurchase = BackupData['purchases'][number]
type BackupPurchaseLine = BackupPurchase['lines'][number]

function packageSnapshotIssues(purchaseId: Id, line: BackupPurchaseLine): string[] {
  const snapshotFields = [
    line.presentationId,
    line.presentationName,
    line.packageQuantity,
    line.unitsPerPresentation,
  ]
  const presentFields = snapshotFields.filter((value) => value !== undefined).length
  if (presentFields === 0) return []
  if (presentFields < snapshotFields.length) {
    return [`La línea de compra por paquete de "${purchaseId}" está incompleta.`]
  }
  if ((line.packageQuantity ?? 0) * (line.unitsPerPresentation ?? 0) !== line.quantity) {
    return [`Las unidades de la línea de compra por paquete de "${purchaseId}" no coinciden.`]
  }
  return []
}

function purchaseLineIssues(
  purchaseId: Id,
  line: BackupPurchaseLine,
  products: ReadonlySet<Id>,
  lots: ReadonlyMap<Id, BackupData['lots'][number]>,
): string[] {
  const issues: string[] = []
  if (!products.has(line.productId)) {
    issues.push(`La compra "${purchaseId}" referencia un producto inexistente.`)
  }
  const lot = lots.get(line.lotId)
  if (!lot || lot.productId !== line.productId) {
    issues.push(`La compra "${purchaseId}" referencia un lote inexistente o de otro producto.`)
  }
  issues.push(...packageSnapshotIssues(purchaseId, line))
  return issues
}

function purchaseIssues(backup: BackupData): string[] {
  const issues: string[] = []
  const products = new Set(backup.products.map((product) => product.id))
  const lots = new Map(backup.lots.map((lot) => [lot.id, lot]))
  const suppliers = new Set(backup.suppliers.map((supplier) => supplier.id))
  const users = new Set(backup.users.map((user) => user.id))

  for (const purchase of backup.purchases) {
    if (!suppliers.has(purchase.supplierId)) {
      issues.push(`La compra "${purchase.id}" referencia un proveedor inexistente.`)
    }
    if (!users.has(purchase.userId)) issues.push(`La compra "${purchase.id}" referencia un usuario inexistente.`)
    const linesTotalCents = purchase.lines.reduce(
      (sum, line) => sum + (line.lineTotalCents ?? line.quantity * line.unitCostCents),
      0,
    )
    if (linesTotalCents !== purchase.totalCents) {
      issues.push(`El total de la compra "${purchase.id}" no coincide con sus líneas.`)
    }
    for (const line of purchase.lines) {
      issues.push(...purchaseLineIssues(purchase.id, line, products, lots))
    }
  }
  return issues
}

function paymentIssues(backup: BackupData): string[] {
  return supplierPaymentIssues(backup)
}

function supplierPaymentIssues(backup: BackupData): string[] {
  const issues: string[] = []
  const purchases = new Map(backup.purchases.map((purchase) => [purchase.id, purchase]))
  const users = new Set(backup.users.map((user) => user.id))
  for (const payment of backup.supplierPayments) {
    const purchase = purchases.get(payment.purchaseId)
    if (!purchase || purchase.supplierId !== payment.supplierId) {
      issues.push(`El abono "${payment.id}" referencia una compra inexistente o de otro proveedor.`)
    }
    if (!users.has(payment.userId)) issues.push(`El abono "${payment.id}" referencia un usuario inexistente.`)
  }
  return issues
}

export function migrateBackupData(backup: BackupData): CurrentBackupData {
  if (backup.version === 3) {
    return { ...backup, purchases: withLineTotals(backup.purchases) }
  }
  if (backup.version === 2 && (backup.customers.length || backup.customerPayments.length || backup.sales.some((sale) => sale.payment.type === 'credit'))) {
    throw new Error('No se puede migrar un respaldo con saldos de clientes.')
  }
  const old = backup
  return {
    ...old,
    version: 3,
    purchases: withLineTotals(old.purchases),
    sales: old.sales.map((sale) => ({
      ...sale,
      payment: sale.payment,
      lines: sale.lines.map((line) => ({
        type: 'product' as const,
        ...line,
        stockMovementIds: old.stockMovements.filter((movement) => movement.type === 'sale' && movement.saleId === sale.id && movement.productId === line.productId && movement.lotId === line.lotId).map((movement) => movement.id),
      })),
    })) as CurrentBackupData['sales'],
    presentations: [], combos: [], productImages: [],
  }
}

/** Completa compras antiguas que no guardaban el total exacto de cada línea. */
function withLineTotals(purchases: BackupData['purchases']): CurrentBackupData['purchases'] {
  return purchases.map((purchase) => ({
    ...purchase,
    lines: purchase.lines.map((line) =>
      line.lineTotalCents === undefined
        ? { ...line, lineTotalCents: line.quantity * line.unitCostCents }
        : line,
    ),
  }))
}

function isRealIsoDate(value: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false
  const parsed = new Date(`${value}T00:00:00.000Z`)
  return !Number.isNaN(parsed.valueOf()) && parsed.toISOString().slice(0, 10) === value
}
