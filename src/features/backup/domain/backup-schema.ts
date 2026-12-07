import { z } from 'zod'

const userSchema = z.object({
  id: z.string(),
  name: z.string(),
  role: z.enum(['owner', 'seller'] as const),
  active: z.boolean(),
})

const categorySchema = z.object({
  id: z.string(),
  name: z.string(),
  expiryAlertDays: z.number(),
})

const productSchema = z.object({
  id: z.string(),
  name: z.string(),
  categoryId: z.string(),
  priceCents: z.number(),
  costCents: z.number(),
  minStock: z.number(),
  isFavorite: z.boolean(),
  active: z.boolean(),
})

const lotSchema = z.object({
  id: z.string(),
  productId: z.string(),
  expiryDate: z.string(),
  unitCostCents: z.number(),
  receivedAt: z.string().datetime(),
})

const stockMovementSchema = z.discriminatedUnion('type', [
  z.object({
    type: z.literal('receipt'),
    id: z.string(),
    productId: z.string(),
    lotId: z.string(),
    occurredAt: z.string().datetime(),
    userId: z.string(),
    quantity: z.number(),
  }),
  z.object({
    type: z.literal('sale'),
    id: z.string(),
    productId: z.string(),
    lotId: z.string(),
    occurredAt: z.string().datetime(),
    userId: z.string(),
    quantity: z.number(),
    saleId: z.string(),
  }),
  z.object({
    type: z.literal('waste'),
    id: z.string(),
    productId: z.string(),
    lotId: z.string(),
    occurredAt: z.string().datetime(),
    userId: z.string(),
    quantity: z.number(),
    reason: z.enum(['expired', 'broken', 'other'] as const),
    lossCents: z.number(),
  }),
  z.object({
    type: z.literal('adjustment'),
    id: z.string(),
    productId: z.string(),
    lotId: z.string(),
    occurredAt: z.string().datetime(),
    userId: z.string(),
    delta: z.number(),
    reason: z.string(),
  }),
])

const legacyPaymentSchema = z.discriminatedUnion('type', [
  z.object({
    type: z.literal('cash'),
    receivedCents: z.number(),
    changeCents: z.number(),
  }),
  z.object({
    type: z.literal('qr'),
    receiptConfirmed: z.literal(true),
  }),
])

const paymentSchema = z.discriminatedUnion('type', [
  z.object({ type: z.literal('cash'), receivedCents: z.number(), changeCents: z.number() }),
  z.object({ type: z.literal('qr'), receiptConfirmed: z.literal(true) }),
  z.object({
    type: z.literal('credit'),
    customerId: z.string(),
    dueDate: z.string(),
  }),
])

const saleLineSchema = z.object({
  productId: z.string(),
  lotId: z.string(),
  quantity: z.number(),
  unitPriceCents: z.number(),
  unitCostCents: z.number(),
})

const saleSchema = z.object({
  id: z.string(),
  cashSessionId: z.string(),
  sellerId: z.string(),
  lines: z.array(saleLineSchema),
  totalCents: z.number(),
  payment: paymentSchema,
  createdAt: z.string().datetime(),
})

const legacySaleSchema = saleSchema.extend({ payment: legacyPaymentSchema })

const cashClosingSchema = z.object({
  countedCents: z.number(),
  expectedCents: z.number(),
  differenceCents: z.number(),
  explanation: z.string(),
})

const cashSessionSchema = z.object({
  id: z.string(),
  sellerId: z.string(),
  openedAt: z.string().datetime(),
  openingFloatCents: z.number(),
  closedAt: z.string().datetime().optional(),
  closing: cashClosingSchema.optional(),
})

const cashExpenseSchema = z.object({
  id: z.string(),
  cashSessionId: z.string(),
  amountCents: z.number(),
  description: z.string(),
  createdAt: z.string().datetime(),
})

const settingSchema = z.object({
  id: z.string(),
  value: z.unknown(),
})

const supplierSchema = z.object({
  id: z.string(),
  name: z.string(),
  phone: z.string(),
  orderChannel: z.string(),
  notes: z.string(),
  active: z.boolean(),
})

const purchaseLineSchema = z.object({
  productId: z.string(),
  lotId: z.string(),
  quantity: z.number(),
  unitCostCents: z.number(),
  expiryDate: z.string(),
})

const purchaseSchema = z.object({
  id: z.string(),
  supplierId: z.string(),
  paymentTerm: z.enum(['cash', 'credit'] as const),
  dueDate: z.string().optional(),
  lines: z.array(purchaseLineSchema),
  totalCents: z.number(),
  paidCents: z.number(),
  notes: z.string(),
  userId: z.string(),
  createdAt: z.string().datetime(),
})

const supplierPaymentSchema = z.object({
  id: z.string(),
  purchaseId: z.string(),
  supplierId: z.string(),
  amountCents: z.number(),
  note: z.string(),
  userId: z.string(),
  paidAt: z.string().datetime(),
})

const customerSchema = z.object({
  id: z.string(),
  name: z.string(),
  phone: z.string(),
  creditLimitCents: z.number(),
  creditDays: z.number(),
  active: z.boolean(),
})

const customerPaymentSchema = z.object({
  id: z.string(),
  customerId: z.string(),
  saleId: z.string().optional(),
  amountCents: z.number(),
  method: z.enum(['cash', 'qr'] as const),
  paidAt: z.string().datetime(),
  userId: z.string(),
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

export const backupSchema = z.discriminatedUnion('version', [backupV1Schema, backupV2Schema])

export type BackupData = z.infer<typeof backupSchema>
export type CurrentBackupData = z.infer<typeof backupV2Schema>

export function migrateBackupData(backup: BackupData): CurrentBackupData {
  if (backup.version === 2) return backup

  return { ...backup, version: 2, customers: [], customerPayments: [] }
}
