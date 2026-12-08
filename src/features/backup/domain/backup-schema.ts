import { z } from 'zod'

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

const paymentSchema = z.discriminatedUnion('type', [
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

const saleLineSchema = z.object({
  productId: idSchema,
  lotId: idSchema,
  quantity: positiveIntegerSchema,
  unitPriceCents: nonnegativeIntegerSchema,
  unitCostCents: nonnegativeIntegerSchema,
})

const saleSchema = z.object({
  id: idSchema,
  cashSessionId: idSchema,
  sellerId: idSchema,
  lines: z.array(saleLineSchema),
  totalCents: nonnegativeIntegerSchema,
  payment: paymentSchema,
  createdAt: z.string().datetime(),
})

const legacySaleSchema = saleSchema.extend({ payment: legacyPaymentSchema })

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
  expiryDate: isoDateSchema,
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
  sales: z.array(saleSchema),
  customers: z.array(customerSchema),
  customerPayments: z.array(customerPaymentSchema),
})

const backupPayloadSchema = z.discriminatedUnion('version', [backupV1Schema, backupV2Schema])

export type BackupData = z.infer<typeof backupPayloadSchema>
export type CurrentBackupData = z.infer<typeof backupV2Schema>

export const backupSchema = backupPayloadSchema.superRefine((backup, context) => {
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
  const seen = new Set<string>()
  for (const values of Object.values(backup)) {
    if (!Array.isArray(values)) continue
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
  const customers = new Set(backup.version === 2 ? backup.customers.map((customer) => customer.id) : [])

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
    issues.push(...saleCreditIssue(sale, customers))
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
    if (!products.has(line.productId)) issues.push(`La venta "${sale.id}" referencia un producto inexistente.`)
    const lot = lots.get(line.lotId)
    if (!lot || lot.productId !== line.productId) {
      issues.push(`La venta "${sale.id}" referencia un lote inexistente o de otro producto.`)
    }
  }
  return issues
}

function saleCreditIssue(sale: BackupData['sales'][number], customers: Set<string>): string[] {
  if (sale.payment.type === 'credit' && !customers.has(sale.payment.customerId)) {
    return [`La venta "${sale.id}" referencia un cliente inexistente.`]
  }
  return []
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
    if (purchase.lines.reduce((sum, line) => sum + line.quantity * line.unitCostCents, 0) !== purchase.totalCents) {
      issues.push(`El total de la compra "${purchase.id}" no coincide con sus líneas.`)
    }
    for (const line of purchase.lines) {
      if (!products.has(line.productId)) issues.push(`La compra "${purchase.id}" referencia un producto inexistente.`)
      const lot = lots.get(line.lotId)
      if (!lot || lot.productId !== line.productId) {
        issues.push(`La compra "${purchase.id}" referencia un lote inexistente o de otro producto.`)
      }
    }
  }
  return issues
}

function paymentIssues(backup: BackupData): string[] {
  return [...supplierPaymentIssues(backup), ...customerPaymentIssues(backup)]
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

function customerPaymentIssues(backup: BackupData): string[] {
  if (backup.version === 1) return []

  const issues: string[] = []
  const customers = new Set(backup.customers.map((customer) => customer.id))
  const sales = new Set(backup.sales.map((sale) => sale.id))
  const users = new Set(backup.users.map((user) => user.id))
  for (const payment of backup.customerPayments) {
    if (!customers.has(payment.customerId)) issues.push(`El abono "${payment.id}" referencia un cliente inexistente.`)
    if (payment.saleId && !sales.has(payment.saleId)) {
      issues.push(`El abono "${payment.id}" referencia una venta inexistente.`)
    }
    if (!users.has(payment.userId)) issues.push(`El abono "${payment.id}" referencia un usuario inexistente.`)
  }
  return issues
}

export function migrateBackupData(backup: BackupData): CurrentBackupData {
  if (backup.version === 2) return backup

  return BACKUP_MIGRATIONS[backup.version](backup)
}

type LegacyBackup = Extract<BackupData, { version: 1 }>
const BACKUP_MIGRATIONS: Record<1, (backup: LegacyBackup) => CurrentBackupData> = {
  1: (backup) => ({ ...backup, version: 2, customers: [], customerPayments: [] }),
}

function isRealIsoDate(value: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false
  const parsed = new Date(`${value}T00:00:00.000Z`)
  return !Number.isNaN(parsed.valueOf()) && parsed.toISOString().slice(0, 10) === value
}
