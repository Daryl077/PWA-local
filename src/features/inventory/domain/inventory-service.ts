import type { AppError, Id, IsoDate, IsoDateTime, Result } from '../../../contracts/common'
import type { Category, Combo, Lot, ProductImage, Purchase, Role, StockMovement, WasteReason } from '../../../contracts/entities'
import type {
  ComboAvailability,
  AuthService,
  ExpiringLot,
  InventoryService,
  LotAllocation,
  LotView,
  ProductView,
} from '../../../contracts/services'
import type { Repositories, Storage } from '../../../contracts/storage'
import { todayInLaPaz } from '../../../shared/dates'
import { formatCents } from '../../../shared/money'
import { InventoryServiceImpl as InventoryCatalogServiceImpl } from './inventory-catalog-service'
import { createLot, isoDateSchema, invalidLotError } from './lot'
import { editLotInputSchema, type EditLotInput } from './schemas'
import { allocateLotsForSale, getAvailableStock, getLotStock } from './stock-logic'
import {
  createAdjustmentMovement,
  createReceiptMovement,
  createWasteMovement,
  positiveQuantitySchema,
} from './stock-movement'
import { productImageDataSchema } from './product-image'

const DEFAULT_EXPIRY_ALERT_DAYS = 30
const MILLISECONDS_PER_DAY = 24 * 60 * 60 * 1000

/**
 * Datos variables que la app real no puede recibir por el contrato: el reloj y
 * el generador de identificadores. Las pruebas los fijan para ser deterministas.
 */
export type InventoryServiceOptions = {
  now?: () => IsoDateTime
  newId?: () => Id
}

/** Parte del contrato que cubre este servicio: lotes, stock y sus movimientos. */
export type LotInventoryService = Pick<
  InventoryService,
  | 'getStock'
  | 'allocateForSale'
  | 'listExpiringLots'
  | 'registerWaste'
  | 'receiveLot'
  | 'editLot'
  | 'getLotPresentationComboSoldUnits'
  | 'adjustStock'
>

/** Asigna lotes leyendo los mismos repositorios de la transacción de venta. */
export async function allocateForSaleInTx(
  repositories: Pick<Repositories, 'lots' | 'stockMovements'>,
  productId: Id,
  quantity: number,
  today: IsoDate,
): Promise<Result<LotAllocation[]>> {
  const [lots, movements] = await Promise.all([
    repositories.lots.list(),
    repositories.stockMovements.list(),
  ])

  return allocateLotsForSale(lots, movements, productId, quantity, today)
}

/**
 * Inventario real sobre las interfaces de almacenamiento (RF-INV-02 a RF-INV-06).
 * Calcula con las reglas puras del dominio y guarda lotes con `Repository` y
 * movimientos con `AppendOnlyRepository`.
 */
export class LotInventoryServiceImpl implements LotInventoryService {
  protected readonly now: () => IsoDateTime
  private readonly newId: () => Id

  constructor(
    private readonly storage: Storage,
    protected readonly auth: AuthService,
    options: InventoryServiceOptions = {},
  ) {
    this.now = options.now ?? (() => new Date().toISOString())
    this.newId = options.newId ?? (() => globalThis.crypto.randomUUID())
  }

  private checkPermission(action: 'receive_lot' | 'edit_lots' | 'register_waste' | 'adjust_stock'): AppError | null {
    if (!this.auth.can(action)) {
      return notAuthorizedError(action)
    }
    return null
  }

  /** Stock disponible del producto, sin contar lotes vencidos (RF-INV-02, R-02). */
  async getStock(productId: Id, today: IsoDate): Promise<number> {
    const [lots, movements] = await this.loadInventory()

    return getAvailableStock(lots, movements, productId, today)
  }

  /** Asigna lotes por PEPS sin guardar movimientos; la venta los crea después (RF-INV-06). */
  async allocateForSale(
    productId: Id,
    quantity: number,
    today: IsoDate,
  ): Promise<Result<LotAllocation[]>> {
    const [lots, movements] = await this.loadInventory()

    return allocateLotsForSale(lots, movements, productId, quantity, today)
  }

  allocateForSaleFromTx(
    repositories: Pick<Repositories, 'lots' | 'stockMovements'>,
    productId: Id,
    quantity: number,
    today: IsoDate,
  ): Promise<Result<LotAllocation[]>> {
    return allocateForSaleInTx(repositories, productId, quantity, today)
  }

  /** Lotes con stock que vencen dentro del umbral de su categoría (RF-INV-04, R-03). */
  async listExpiringLots(today: IsoDate, viewerRole: Role): Promise<ExpiringLot[]> {
    void viewerRole
    const [lots, movements, products, categories] = await Promise.all([
      this.storage.repositories.lots.list(),
      this.storage.repositories.stockMovements.list(),
      this.storage.repositories.products.list(),
      this.storage.repositories.categories.list(),
    ])

    const productsById = new Map(products.map((product) => [product.id, product]))
    const categoriesById = new Map(categories.map((category) => [category.id, category]))
    const expiringLots: ExpiringLot[] = []

    for (const lot of lots) {
      const product = productsById.get(lot.productId)
      if (!product) continue

      const category = categoriesById.get(product.categoryId)
      const alertDays = category?.expiryAlertDays ?? DEFAULT_EXPIRY_ALERT_DAYS
      const daysLeft = daysBetween(today, lot.expiryDate)

      if (daysLeft > alertDays) continue
      if (getLotStock(movements, lot.id) <= 0) continue

      expiringLots.push({
        lotId: lot.id,
        productId: lot.productId,
        productName: product.name,
        expiryDate: lot.expiryDate,
        daysLeft,
        unitCostCents: this.auth.can('view_costs') ? lot.unitCostCents : null,
      })
    }

    return expiringLots.sort(
      (left, right) =>
        left.daysLeft - right.daysLeft ||
        left.productName.localeCompare(right.productName) ||
        left.lotId.localeCompare(right.lotId),
    )
  }

  /** Crea el lote y su movimiento de ingreso en una sola transacción (RF-INV-03). */
  async receiveLot(input: ReceiveLotInput): Promise<Result<Lot>> {
    const permError = this.checkPermission('receive_lot')
    if (permError) return { ok: false, error: permError }

    // Valida antes de abrir la transacción: una entrada inválida no debe
    // consumir una transacción (RF-INV-03).
    const parsedQuantity = positiveQuantitySchema.safeParse(input.quantity)
    if (!parsedQuantity.success) {
      return { ok: false, error: invalidLotQuantityError(parsedQuantity.error.issues[0]?.message) }
    }
    const parsedDate = isoDateSchema.safeParse(input.expiryDate)
    if (!parsedDate.success) {
      return { ok: false, error: invalidLotError(parsedDate.error.issues[0]?.message) }
    }
    const product = await this.storage.repositories.products.get(input.productId)
    if (!product) return { ok: false, error: productNotFoundError(input.productId) }
    const today = todayInLaPaz(new Date(this.now()))
    if (input.expiryDate < today && !input.acceptExpired) {
      return { ok: false, error: lotAlreadyExpiredError(input.expiryDate, today) }
    }

    return await this.storage.transaction(async (repositories) => {
      return await receiveLotIntoTx(input, repositories, this.now, this.newId)
    })
  }

  /** Cuenta solo ventas de lotes ligadas a líneas de presentación o combo (RF-INV-10). */
  async getLotPresentationComboSoldUnits(lotId: Id): Promise<number> {
    const [sales, movements] = await Promise.all([
      this.storage.repositories.sales.list(),
      this.storage.repositories.stockMovements.list(),
    ])
    const movementsById = new Map(
      movements
        .filter((movement) => movement.type === 'sale' && movement.lotId === lotId)
        .map((movement) => [movement.id, movement]),
    )

    let soldUnits = 0
    for (const sale of sales) {
      for (const line of sale.lines) {
        if (line.type === 'product') continue
        for (const movementId of line.stockMovementIds) {
          const movement = movementsById.get(movementId)
          if (movement?.type === 'sale') soldUnits += movement.quantity
        }
      }
    }
    return soldUnits
  }

  /** Corrige costo y vencimiento del lote y su compra, si existe, de forma atómica (RF-INV-10). */
  async editLot(input: EditLotInput): Promise<Result<Lot>> {
    const permissionError = this.checkPermission('edit_lots')
    if (permissionError) return { ok: false, error: permissionError }

    const parsed = editLotInputSchema.safeParse(input)
    if (!parsed.success) {
      return { ok: false, error: invalidLotEditInputError(parsed.error.issues[0]?.message) }
    }

    return this.storage.transaction(async (repositories) => {
      const existingLot = await repositories.lots.get(parsed.data.lotId)
      if (!existingLot) return { ok: false, error: lotNotFoundError(parsed.data.lotId) }

      const updatedLot: Lot = {
        ...existingLot,
        unitCostCents: parsed.data.unitCostCents,
        expiryDate: parsed.data.expiryDate,
      }
      const purchases = await repositories.purchases.list()
      const purchase = purchases.find((item) => item.lines.some((line) => line.lotId === existingLot.id))
      if (!purchase) {
        await repositories.lots.put(updatedLot)
        return { ok: true, value: updatedLot }
      }

      const updatedPurchase = applyLotCorrectionToPurchase(
        purchase,
        existingLot.id,
        parsed.data.unitCostCents,
        parsed.data.expiryDate,
      )
      if (!updatedPurchase.ok) return updatedPurchase

      await repositories.lots.put(updatedLot)
      await repositories.purchases.put(updatedPurchase.value)
      return { ok: true, value: updatedLot }
    })
  }

  /** Merma de un lote; calcula la pérdida con su costo y exige motivo (RF-INV-05, R-06). */
  async registerWaste(input: {
    lotId: Id
    quantity: number
    reason: WasteReason
    userId: Id
  }): Promise<Result<StockMovement>> {
    const permError = this.checkPermission('register_waste')
    if (permError) return { ok: false, error: permError }

    const parsedQuantity = positiveQuantitySchema.safeParse(input.quantity)
    if (!parsedQuantity.success) {
      return {
        ok: false,
        error: invalidWasteQuantityError(parsedQuantity.error.issues[0]?.message),
      }
    }

    return await this.storage.transaction(async (repositories) => {
      const lot = await repositories.lots.get(input.lotId)
      if (!lot) return { ok: false, error: lotNotFoundError(input.lotId) }

      const available = Math.max(
        0,
        getLotStock(await repositories.stockMovements.list(), lot.id),
      )
      if (parsedQuantity.data > available) {
        return { ok: false, error: insufficientWasteError(available, parsedQuantity.data) }
      }

      const movementResult = createWasteMovement({
        id: this.newId(),
        lot,
        quantity: parsedQuantity.data,
        reason: input.reason,
        userId: input.userId,
        occurredAt: this.now(),
      })
      if (!movementResult.ok) return movementResult

      await repositories.stockMovements.add(movementResult.value)

      return { ok: true, value: movementResult.value }
    })
  }

  /** Ajuste de inventario con delta y motivo; nunca deja stock negativo (RF-INV-05). */
  async adjustStock(input: {
    lotId: Id
    delta: number
    reason: string
    userId: Id
  }): Promise<Result<StockMovement>> {
    const permError = this.checkPermission('adjust_stock')
    if (permError) return { ok: false, error: permError }

    return await this.storage.transaction(async (repositories) => {
      const lot = await repositories.lots.get(input.lotId)
      if (!lot) return { ok: false, error: lotNotFoundError(input.lotId) }

      const movementResult = createAdjustmentMovement({
        id: this.newId(),
        lot,
        delta: input.delta,
        reason: input.reason,
        userId: input.userId,
        occurredAt: this.now(),
      })
      if (!movementResult.ok) return movementResult

      const currentStock = Math.max(
        0,
        getLotStock(await repositories.stockMovements.list(), lot.id),
      )
      const delta = movementResult.value.delta
      if (currentStock + delta < 0) {
        return { ok: false, error: insufficientAdjustmentError(currentStock, delta) }
      }

      await repositories.stockMovements.add(movementResult.value)

      return { ok: true, value: movementResult.value }
    })
  }

  private async loadInventory(): Promise<[Lot[], StockMovement[]]> {
    return Promise.all([
      this.storage.repositories.lots.list(),
      this.storage.repositories.stockMovements.list(),
    ])
  }
}

/** Implementación completa del contrato de inventario sobre el almacenamiento local. */
/** Aplica el nuevo costo del lote a su compra conservando el redondeo histórico (R-15, RF-COM-08). */
function applyLotCorrectionToPurchase(
  purchase: Purchase,
  lotId: Id,
  unitCostCents: number,
  expiryDate: IsoDate,
): Result<Purchase> {
  const purchaseLine = purchase.lines.find((line) => line.lotId === lotId)
  if (!purchaseLine) return { ok: true, value: purchase }

  const lineDeltaCents = (unitCostCents - purchaseLine.unitCostCents) * purchaseLine.quantity
  const totalCents = purchase.totalCents + lineDeltaCents
  const lineTotalCents = purchaseLine.lineTotalCents + lineDeltaCents
  const amountsAreValid = [totalCents, lineTotalCents].every(
    (amount) => Number.isSafeInteger(amount) && amount >= 0,
  )
  if (!amountsAreValid) {
    return { ok: false, error: invalidPurchaseTotalError() }
  }
  if (purchase.paymentTerm === 'credit' && totalCents < purchase.paidCents) {
    return { ok: false, error: purchaseTotalBelowPaidError(totalCents, purchase.paidCents) }
  }

  return {
    ok: true,
    value: {
      ...purchase,
      lines: purchase.lines.map((line) =>
        line.lotId === lotId
          ? { ...line, unitCostCents, lineTotalCents, expiryDate }
          : line,
      ),
      totalCents,
      paidCents: purchase.paymentTerm === 'cash' ? totalCents : purchase.paidCents,
    },
  }
}

export class InventoryServiceImpl extends LotInventoryServiceImpl implements InventoryService {
  private readonly catalog: InventoryCatalogServiceImpl

  constructor(storage: Storage, auth: AuthService, options: InventoryServiceOptions = {}) {
    super(storage, auth, options)
    this.catalog = new InventoryCatalogServiceImpl(storage, auth)
    this.repositoriesStorage = storage
  }

  private readonly repositoriesStorage: Storage

  listCategories(): Promise<Category[]> {
    return this.catalog.listCategories()
  }

  createCategory(input: Parameters<InventoryService['createCategory']>[0]) {
    return this.catalog.createCategory(input)
  }

  updateCategory(input: Parameters<InventoryService['updateCategory']>[0]) {
    return this.catalog.updateCategory(input)
  }

  deleteCategory(id: Id) {
    return this.catalog.deleteCategory(id)
  }

  listProducts(): Promise<ProductView[]> {
    return this.catalog.listProducts()
  }

  listPresentations(productId?: Id) {
    return this.catalog.listPresentations(productId)
  }

  createPresentation(input: Parameters<InventoryService['createPresentation']>[0]) {
    return this.catalog.createPresentation(input)
  }

  updatePresentation(input: Parameters<InventoryService['updatePresentation']>[0]) {
    return this.catalog.updatePresentation(input)
  }

  async listLots(productId?: Id): Promise<LotView[]> {
    const lots = await this.repositoriesStorage.repositories.lots.list()
    const canViewCosts = this.auth.can('view_costs')

    return lots
      .filter((lot) => productId === undefined || lot.productId === productId)
      .map((lot) => ({
        ...lot,
        unitCostCents: canViewCosts ? lot.unitCostCents : null,
      }))
  }

  async listMovements(filter?: {
    productId?: Id
    from?: IsoDateTime
    to?: IsoDateTime
  }): Promise<StockMovement[]> {
    const movements = await this.repositoriesStorage.repositories.stockMovements.list()
    return movements.filter((movement) => {
      if (filter?.productId && movement.productId !== filter.productId) return false
      if (filter?.from && movement.occurredAt < filter.from) return false
      if (filter?.to && movement.occurredAt > filter.to) return false
      return true
    })
  }

  createProduct(input: Parameters<InventoryService['createProduct']>[0]) {
    return this.catalog.createProduct(input)
  }

  updateProduct(input: Parameters<InventoryService['updateProduct']>[0]) {
    return this.catalog.updateProduct(input)
  }

  listCombos(): Promise<Combo[]> {
    return this.catalog.listCombos()
  }

  createCombo(input: Parameters<InventoryService['createCombo']>[0]) {
    return this.catalog.createCombo(input)
  }

  updateCombo(input: Parameters<InventoryService['updateCombo']>[0]) {
    return this.catalog.updateCombo(input)
  }

  deleteCombo(id: Id) {
    return this.catalog.deleteCombo(id)
  }

  async getComboAvailability(comboId: Id, today: IsoDate): Promise<Result<ComboAvailability>> {
    const combo = await this.repositoriesStorage.repositories.combos.get(comboId)
    if (!combo) return { ok: false, error: comboNotFoundError(comboId) }
    if (!combo.active || combo.components.length === 0) {
      return { ok: true, value: { comboId, availableQuantity: 0 } }
    }

    const [products, lots, movements] = await Promise.all([
      this.repositoriesStorage.repositories.products.list(),
      this.repositoriesStorage.repositories.lots.list(),
      this.repositoriesStorage.repositories.stockMovements.list(),
    ])
    const productsById = new Map(products.map((product) => [product.id, product]))
    let availableQuantity = Number.MAX_SAFE_INTEGER

    for (const component of combo.components) {
      const product = productsById.get(component.productId)
      if (!product?.active) return { ok: true, value: { comboId, availableQuantity: 0 } }
      const productStock = getAvailableStock(lots, movements, component.productId, today)
      availableQuantity = Math.min(availableQuantity, Math.floor(productStock / component.quantity))
    }

    return { ok: true, value: { comboId, availableQuantity } }
  }

  async getProductImage(productId: Id): Promise<ProductImage | null> {
    return await this.repositoriesStorage.repositories.productImages.get(productId) ?? null
  }

  async saveProductImage(input: { productId: Id; dataBase64: string }): Promise<Result<ProductImage>> {
    if (!this.auth.can('manage_products')) return { ok: false, error: imageNotAuthorizedError() }
    const parsedImage = productImageDataSchema.safeParse(input.dataBase64)
    if (!parsedImage.success) return { ok: false, error: invalidProductImageError() }

    return await this.repositoriesStorage.transaction(async (repositories): Promise<Result<ProductImage>> => {
      const product = await repositories.products.get(input.productId)
      if (!product) return { ok: false, error: productNotFoundError(input.productId) }
      const image: ProductImage = {
        id: product.id,
        productId: product.id,
        mimeType: 'image/jpeg',
        dataBase64: parsedImage.data,
        createdAt: this.now(),
      }
      await repositories.productImages.put(image)
      return { ok: true, value: image }
    })
  }

  async removeProductImage(productId: Id): Promise<Result<void>> {
    if (!this.auth.can('manage_products')) return { ok: false, error: imageNotAuthorizedError() }
    return await this.repositoriesStorage.transaction(async (repositories): Promise<Result<void>> => {
      const product = await repositories.products.get(productId)
      if (!product) return { ok: false, error: productNotFoundError(productId) }
      await repositories.productImages.delete(product.id)
      return { ok: true, value: undefined }
    })
  }

  deleteProduct(id: Id) {
    return this.catalog.deleteProduct(id)
  }
}

function daysBetween(from: IsoDate, to: IsoDate): number {
  return Math.round((dateToUtc(to) - dateToUtc(from)) / MILLISECONDS_PER_DAY)
}

function dateToUtc(date: IsoDate): number {
  const [year, month, day] = date.split('-').map(Number)

  return Date.UTC(year ?? 0, (month ?? 1) - 1, day ?? 1)
}

function invalidLotQuantityError(detail: string | undefined): AppError {
  return {
    code: 'INVALID_LOT_QUANTITY',
    what: 'No se pudo registrar el lote.',
    why: detail ?? 'La cantidad del lote no es válida.',
    how: 'Escribe una cantidad entera mayor que cero.',
  }
}

function invalidWasteQuantityError(detail: string | undefined): AppError {
  return {
    code: 'INVALID_WASTE_QUANTITY',
    what: 'No se pudo registrar la merma.',
    why: detail ?? 'La cantidad de la merma no es válida.',
    how: 'Escribe una cantidad entera mayor que cero.',
  }
}

function lotNotFoundError(lotId: Id): AppError {
  return {
    code: 'LOT_NOT_FOUND',
    what: 'No se encontró el lote.',
    why: `El lote ${lotId} no existe en este dispositivo.`,
    how: 'Actualiza el inventario y vuelve a intentarlo.',
  }
}

function invalidLotEditInputError(detail: string | undefined): AppError {
  return {
    code: 'INVALID_LOT_EDIT',
    what: 'No se pudo corregir el lote.',
    why: detail ?? 'El costo unitario o la fecha de vencimiento no son válidos.',
    how: 'Escribe un costo no negativo en bolivianos y una fecha real con formato AAAA-MM-DD.',
  }
}

function invalidPurchaseTotalError(): AppError {
  return {
    code: 'INVALID_PURCHASE_TOTAL',
    what: 'No se pudo recalcular el total de la compra.',
    why: 'La corrección produce un total fuera del rango permitido.',
    how: 'Revisa el costo unitario y vuelve a intentarlo.',
  }
}

function purchaseTotalBelowPaidError(totalCents: number, paidCents: number): AppError {
  return {
    code: 'PURCHASE_TOTAL_BELOW_PAID',
    what: 'No se puede reducir el total de la compra por debajo de lo pagado.',
    why: `El total corregido sería ${formatCents(totalCents)} y ya se pagaron ${formatCents(paidCents)}.`,
    how: 'Revisa el costo unitario o acuerda con el proveedor la devolución del excedente antes de volver a guardar.',
  }
}

function insufficientWasteError(available: number, requested: number): AppError {
  return {
    code: 'INSUFFICIENT_STOCK',
    what: 'No se pudo registrar la merma.',
    why: `Solo quedan ${available} unidades en el lote y quieres dar de baja ${requested}.`,
    how: 'Revisa el stock del lote o pide un ajuste al dueño.',
  }
}

function insufficientAdjustmentError(currentStock: number, delta: number): AppError {
  return {
    code: 'INSUFFICIENT_STOCK',
    what: 'No se pudo ajustar el stock.',
    why: `El lote tiene ${currentStock} unidades y el ajuste de ${delta} dejaría el stock en ${currentStock + delta}.`,
    how: 'Revisa el conteo físico y vuelve a intentarlo.',
  }
}

function notAuthorizedError(action: 'receive_lot' | 'edit_lots' | 'register_waste' | 'adjust_stock'): AppError {
  const messages: Record<'receive_lot' | 'edit_lots' | 'register_waste' | 'adjust_stock', { what: string; why: string; how: string }> = {
    receive_lot: {
      what: 'No se pudo recibir el lote.',
      why: 'Solo el Dueño con la sesión activa puede ingresar lotes al inventario.',
      how: 'Inicia sesión con la cuenta del Dueño y vuelve a intentarlo.',
    },
    edit_lots: {
      what: 'No se pudo corregir el lote.',
      why: 'Solo el Dueño con la sesión activa puede cambiar el costo o vencimiento de un lote.',
      how: 'Inicia sesión con la cuenta del Dueño y vuelve a intentarlo.',
    },
    register_waste: {
      what: 'No se pudo registrar la merma.',
      why: 'Solo el Dueño con la sesión activa puede registrar mermas de inventario.',
      how: 'Inicia sesión con la cuenta del Dueño y vuelve a intentarlo.',
    },
    adjust_stock: {
      what: 'No se pudo ajustar el stock.',
      why: 'Solo el Dueño con la sesión activa puede ajustar el inventario.',
      how: 'Inicia sesión con la cuenta del Dueño y vuelve a intentarlo.',
    },
  }

  const msg = messages[action]
  return {
    code: 'NOT_AUTHORIZED',
    what: msg.what,
    why: msg.why,
    how: msg.how,
  }
}

function productNotFoundError(productId: Id): AppError {
  return {
    code: 'PRODUCT_NOT_FOUND',
    what: 'No se encontró el producto.',
    why: `El producto ${productId} no existe en este dispositivo.`,
    how: 'Crea el producto primero y luego intenta recibir el lote.',
  }
}

function lotAlreadyExpiredError(expiryDate: IsoDate, today: string): AppError {
  return {
    code: 'LOT_ALREADY_EXPIRED',
    what: 'No se puede recibir un lote ya vencido.',
    why: `El lote vence el ${expiryDate} y hoy es ${today}.`,
    how: 'Si estás seguro de que quieres ingresarlo igual, confírmalo explícitamente.',
  }
}

function comboNotFoundError(comboId: Id): AppError {
  return {
    code: 'COMBO_NOT_FOUND',
    what: 'No se encontró el combo.',
    why: `El combo ${comboId} no existe en este dispositivo.`,
    how: 'Actualiza la lista de combos y vuelve a intentarlo.',
  }
}

function imageNotAuthorizedError(): AppError {
  return {
    code: 'NOT_AUTHORIZED',
    what: 'No se pudo cambiar la imagen del producto.',
    why: 'Solo el Dueño puede guardar o quitar imágenes.',
    how: 'Inicia sesión con la cuenta del Dueño y vuelve a intentarlo.',
  }
}

function invalidProductImageError(): AppError {
  return {
    code: 'INVALID_PRODUCT_IMAGE',
    what: 'No se pudo guardar la imagen.',
    why: 'La imagen no es un JPEG válido en base64 o supera los 60 KB.',
    how: 'Elige una imagen y espera a que termine de reducirse antes de guardar.',
  }
}

/** Datos para recibir un lote dentro de una transacción (RF-INV-03). */
export type ReceiveLotInput = {
  productId: Id
  quantity: number
  expiryDate: IsoDate
  unitCostCents: number
  userId: Id
  /** Confirma explícitamente el ingreso de un lote ya vencido (RF-INV-02). */
  acceptExpired?: boolean
}

/**
 * Crea el lote y su movimiento de ingreso dentro de una transacción ajena.
 * Asume que la entrada ya fue validada (por `receiveLot` o por
 * `registerPurchase`). No abre transacción propia: se espera dentro de una
 * ajena, para que compra y stock queden en una sola.
 */
export async function receiveLotIntoTx(
  input: ReceiveLotInput,
  repos: Repositories,
  now: () => IsoDateTime,
  newId: () => Id,
): Promise<Result<Lot>> {
  const receivedAt = now()
  const lotResult = createLot({
    id: newId(),
    productId: input.productId,
    expiryDate: input.expiryDate,
    unitCostCents: input.unitCostCents,
    receivedAt,
  })
  if (!lotResult.ok) return lotResult

  const lot = lotResult.value
  const movementResult = createReceiptMovement({
    id: newId(),
    lot,
    quantity: input.quantity,
    userId: input.userId,
    occurredAt: receivedAt,
  })
  if (!movementResult.ok) return movementResult

  const movement = movementResult.value
  await repos.lots.put(lot)
  await repos.stockMovements.add(movement)

  return { ok: true, value: lot }
}
