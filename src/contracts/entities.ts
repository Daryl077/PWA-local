// Entidades del dominio (docs/CONTRATOS.md).
import type { Cents, Id, IsoDate, IsoDateTime } from './common'

export type Role = 'owner' | 'seller'

/** Usuario tal como lo ve la aplicación. Nunca incluye la contraseña ni su hash. */
export type UserInfo = {
  id: Id
  name: string
  role: Role
  active: boolean
}

/** Usuario guardado en el dispositivo. Solo lo usa el módulo auth y el almacenamiento. */
export type UserRecord = UserInfo & { passwordHash: string }

export type Category = {
  id: Id
  name: string
  expiryAlertDays: number
}

export type Product = {
  id: Id
  name: string
  categoryId: Id
  priceCents: Cents
  costCents: Cents
  minStock: number
  isFavorite: boolean
  active: boolean
}

export type Lot = {
  id: Id
  productId: Id
  expiryDate: IsoDate
  unitCostCents: Cents
  receivedAt: IsoDateTime
}

export type WasteReason = 'expired' | 'broken' | 'other'

type MovementBase = {
  id: Id
  productId: Id
  lotId: Id
  occurredAt: IsoDateTime
  userId: Id
}

/** Cada cambio de stock es un movimiento nuevo; no se edita ni se borra. */
export type StockMovement =
  | (MovementBase & { type: 'receipt'; quantity: number })
  | (MovementBase & { type: 'sale'; quantity: number; saleId: Id })
  | (MovementBase & { type: 'waste'; quantity: number; reason: WasteReason; lossCents: Cents })
  | (MovementBase & { type: 'adjustment'; delta: number; reason: string })

export type Payment =
  | { type: 'cash'; receivedCents: Cents; changeCents: Cents }
  | { type: 'qr'; receiptConfirmed: true }
  | { type: 'credit'; customerId: Id; dueDate: IsoDate }

export type SaleLine = {
  productId: Id
  lotId: Id
  quantity: number
  unitPriceCents: Cents
  unitCostCents: Cents
}

export type Sale = {
  id: Id
  cashSessionId: Id
  sellerId: Id
  lines: SaleLine[]
  totalCents: Cents
  payment: Payment
  createdAt: IsoDateTime
}

export type Customer = {
  id: Id
  name: string
  phone: string
  creditLimitCents: Cents
  creditDays: number
  active: boolean
}

/** Abono inmutable de una cuenta por cobrar. */
export type CustomerPayment = {
  id: Id
  customerId: Id
  saleId?: Id
  amountCents: Cents
  method: 'cash' | 'qr'
  paidAt: IsoDateTime
  userId: Id
}

/** Si differenceCents no es 0, explanation dice por qué falta o sobra dinero. */
export type CashClosing = {
  countedCents: Cents
  expectedCents: Cents
  differenceCents: Cents
  explanation: string
}

export type CashSession = {
  id: Id
  sellerId: Id
  openedAt: IsoDateTime
  openingFloatCents: Cents
  closedAt?: IsoDateTime
  closing?: CashClosing
}

export type CashExpense = {
  id: Id
  cashSessionId: Id
  amountCents: Cents
  description: string
  createdAt: IsoDateTime
}

/** Ajuste interno del dispositivo, por ejemplo una preferencia. */
export type Setting = { id: Id; value: unknown }

export type Supplier = {
  id: Id
  name: string
  phone: string
  orderChannel: string
  notes: string
  active: boolean
}

export type PurchasePaymentTerm = 'cash' | 'credit'

export type PurchaseLine = {
  productId: Id
  lotId: Id
  quantity: number
  unitCostCents: Cents
  expiryDate: IsoDate
}

export type Purchase = {
  id: Id
  supplierId: Id
  paymentTerm: PurchasePaymentTerm
  dueDate?: IsoDate
  lines: PurchaseLine[]
  totalCents: Cents
  paidCents: Cents
  notes: string
  userId: Id
  createdAt: IsoDateTime
}

export type SupplierPayment = {
  id: Id
  purchaseId: Id
  supplierId: Id
  amountCents: Cents
  note: string
  userId: Id
  paidAt: IsoDateTime
}
