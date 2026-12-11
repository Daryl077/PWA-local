import type { AppError, Cents, Id, IsoDate, IsoDateTime, Result } from '../../../contracts/common'
import type { Purchase, PurchaseLine, Supplier, SupplierPayment } from '../../../contracts/entities'
import type { AuthService, InventoryService, NewPurchase, NewPurchaseLine, PurchasesService } from '../../../contracts/services'
import type { Repositories, Storage } from '../../../contracts/storage'
import { isRealIsoDate, todayInLaPaz } from '../../../shared/dates'
import { formatCents } from '../../../shared/money'
import { receiveLotIntoTx } from '../../inventory'
import { calculatePackagePricing, type PackagePricingError } from './package-pricing'

export type PurchasesServiceOptions = {
  now?: () => IsoDateTime
  newId?: () => Id
}

function notAuthorizedError(): AppError {
  return {
    code: 'NOT_AUTHORIZED',
    what: 'No tienes permiso para gestionar compras.',
    why: 'Solo el Dueño puede administrar proveedores, compras y abonos.',
    how: 'Inicia sesión con la cuenta del Dueño para realizar esta acción.',
  }
}

function validationError(what: string, why: string, how: string): AppError {
  return {
    code: 'VALIDATION_ERROR',
    what,
    why,
    how,
  }
}

function supplierNotFoundError(id: string): AppError {
  return {
    code: 'SUPPLIER_NOT_FOUND',
    what: 'Proveedor no encontrado.',
    why: `No existe un proveedor registrado con el identificador "${id}".`,
    how: 'Verifica la lista de proveedores registrados o créalo nuevamente.',
  }
}

function purchaseNotFoundError(id: string): AppError {
  return {
    code: 'PURCHASE_NOT_FOUND',
    what: 'Compra no encontrada.',
    why: `No existe una compra registrada con el identificador "${id}".`,
    how: 'Verifica el identificador de la compra en el historial.',
  }
}

function validateSupplierPaymentAmount(amountCents: Cents): AppError | null {
  if (Number.isInteger(amountCents) && amountCents > 0) return null
  return validationError(
    'Monto de abono inválido.',
    'El monto del abono debe ser un número entero en centavos mayor a cero.',
    'Ingresa un monto positivo a abonar.',
  )
}

function validateSupplierPaymentPurchase(
  purchase: Purchase | undefined,
  purchaseId: Id,
  amountCents: Cents,
): Result<Purchase> {
  if (!purchase) return { ok: false, error: purchaseNotFoundError(purchaseId) }
  if (purchase.paymentTerm !== 'credit') {
    return {
      ok: false,
      error: validationError(
        'Operación no permitida en compra al contado.',
        'Las compras al contado ya fueron saldadas completamente en el momento del registro.',
        'Solo se pueden registrar abonos a compras con condición de crédito.',
      ),
    }
  }

  const pendingCents = purchase.totalCents - purchase.paidCents
  if (pendingCents <= 0) {
    return {
      ok: false,
      error: validationError(
        'Esta compra ya está totalmente pagada.',
        'El saldo pendiente es Bs 0,00.',
        'No se requieren más pagos para esta compra.',
      ),
    }
  }
  if (amountCents > pendingCents) {
    return {
      ok: false,
      error: validationError(
        'El abono supera el saldo pendiente.',
        `El saldo restante es de ${formatCents(pendingCents)} y se intentó abonar ${formatCents(amountCents)}.`,
        'Ingresa un monto menor o igual al saldo pendiente.',
      ),
    }
  }
  return { ok: true, value: purchase }
}

function normalizeName(name: string): string {
  return name.trim().toLowerCase()
}

const ISO_DATE_REGEX = /^\d{4}-\d{2}-\d{2}$/

function validateSupplierRequiredStrings(name: string, phone: string, orderChannel: string): AppError | null {
  if (!name.trim()) {
    return validationError(
      'El nombre del proveedor es obligatorio.',
      'No se puede registrar un proveedor sin nombre.',
      'Ingresa el nombre de la empresa o distribuidor.',
    )
  }
  if (!phone.trim()) {
    return validationError(
      'El teléfono o contacto es obligatorio.',
      'Se requiere al menos un número o contacto para pedidos.',
      'Ingresa el teléfono o número de WhatsApp del proveedor.',
    )
  }
  if (!orderChannel.trim()) {
    return validationError(
      'El canal de pedido es obligatorio.',
      'Es necesario saber por qué medio se hacen los pedidos (ej. WhatsApp, llamada, preventista).',
      'Indica el canal de pedido habitual.',
    )
  }
  return null
}

function validateUnitLine(line: NewPurchaseLine, lineNumber: number): AppError | null {
  if (!('quantity' in line) || !Number.isInteger(line.quantity) || line.quantity <= 0) {
    return validationError(
      `Cantidad inválida en la línea ${lineNumber}.`,
      'La cantidad ingresada debe ser un número entero mayor a cero.',
      'Ingresa una cantidad válida.',
    )
  }
  if (!('unitCostCents' in line) || !Number.isInteger(line.unitCostCents) || line.unitCostCents < 0) {
    return validationError(
      `Costo unitario inválido en la línea ${lineNumber}.`,
      'El costo en centavos no puede ser negativo.',
      'Ingresa un costo unitario válido.',
    )
  }
  return null
}

function validatePackageLine(line: NewPurchaseLine, lineNumber: number): AppError | null {
  if (!('packageQuantity' in line) || !Number.isInteger(line.packageQuantity) || line.packageQuantity <= 0) {
    return validationError(
      `Cantidad de paquetes inválida en la línea ${lineNumber}.`,
      'La cantidad de paquetes debe ser un número entero mayor a cero.',
      'Ingresa cuántos paquetes compraste.',
    )
  }
  if (!('packagePriceCents' in line) || !Number.isInteger(line.packagePriceCents) || line.packagePriceCents < 0) {
    return validationError(
      `Precio del paquete inválido en la línea ${lineNumber}.`,
      'El precio en centavos no puede ser negativo.',
      'Ingresa el precio de cada paquete en bolivianos.',
    )
  }
  return null
}

function validateSupplierLine(line: NewPurchaseLine, index: number): AppError | null {
  const lineNumber = index + 1
  if (!line.productId) {
    return validationError(
      `Falta el producto en la línea ${lineNumber}.`,
      'Cada línea de compra debe indicar el producto adquirido.',
      'Selecciona un producto del catálogo.',
    )
  }
  const amountError =
    line.presentationId !== undefined
      ? validatePackageLine(line, lineNumber)
      : validateUnitLine(line, lineNumber)
  if (amountError) return amountError
  if (!line.expiryDate || !ISO_DATE_REGEX.test(line.expiryDate)) {
    return validationError(
      `Fecha de vencimiento inválida en la línea ${lineNumber}.`,
      'Se requiere una fecha de vencimiento en formato YYYY-MM-DD para cada lote.',
      'Indica la fecha de vencimiento del lote ingresado.',
    )
  }
  return null
}

function resolveCreditPayment(
  input: NewPurchase,
  totalCents: Cents,
): Result<{ paidCents: Cents; dueDate: IsoDate }> {
  if (!input.dueDate || !ISO_DATE_REGEX.test(input.dueDate)) {
    return {
      ok: false,
      error: validationError(
        'Falta la fecha de vencimiento del crédito.',
        'Las compras a crédito exigen una fecha de vencimiento acordada con el proveedor.',
        'Indica la fecha límite para pagar este crédito (formato YYYY-MM-DD).',
      ),
    }
  }

  const initialPaid = input.initialPaidCents ?? 0
  if (!Number.isInteger(initialPaid) || initialPaid < 0) {
    return {
      ok: false,
      error: validationError(
        'El abono inicial es inválido.',
        'El monto del abono inicial no puede ser negativo.',
        'Ingresa un monto de abono inicial válido (0 o mayor).',
      ),
    }
  }
  if (initialPaid > totalCents) {
    return {
      ok: false,
      error: validationError(
        'El abono inicial supera el total de la compra.',
        `El total de la compra es ${formatCents(totalCents)} y el abono inicial fue ${formatCents(initialPaid)}.`,
        'Ajusta el abono inicial para que sea menor o igual al total.',
      ),
    }
  }

  return { ok: true, value: { paidCents: initialPaid, dueDate: input.dueDate } }
}

type ResolvedPurchaseLine = {
  productId: Id
  quantity: number
  expiryDate: IsoDate
  unitCostCents: Cents
  lineTotalCents: Cents
  acceptExpired?: boolean
  presentationId?: Id
  presentationName?: string
  packageQuantity?: number
  unitsPerPresentation?: number
}

function purchasePresentationNotFoundError(presentationId: Id, lineNumber: number): AppError {
  return {
    code: 'PURCHASE_PRESENTATION_NOT_FOUND',
    what: `Presentación no encontrada en la línea ${lineNumber}.`,
    why: `La presentación "${presentationId}" no existe en este dispositivo.`,
    how: 'Actualiza la lista de presentaciones del producto y vuelve a intentarlo.',
  }
}

function purchasePresentationInactiveError(name: string, lineNumber: number): AppError {
  return {
    code: 'PURCHASE_PRESENTATION_INACTIVE',
    what: `Presentación inactiva en la línea ${lineNumber}.`,
    why: `La presentación "${name}" está desactivada y no se puede usar en una compra.`,
    how: 'Activa la presentación o elige otra para esa línea.',
  }
}

function purchasePresentationProductMismatchError(lineNumber: number): AppError {
  return {
    code: 'PURCHASE_PRESENTATION_PRODUCT_MISMATCH',
    what: `Presentación de otro producto en la línea ${lineNumber}.`,
    why: 'La presentación elegida pertenece a un producto distinto al de la línea.',
    how: 'Selecciona una presentación del mismo producto.',
  }
}

function packagePricingError(error: PackagePricingError, lineNumber: number): AppError {
  if (error === 'INVALID_PACKAGE_QUANTITY') {
    return validationError(
      `Cantidad de paquetes inválida en la línea ${lineNumber}.`,
      'La cantidad de paquetes debe ser un número entero mayor a cero.',
      'Ingresa cuántos paquetes compraste.',
    )
  }
  if (error === 'INVALID_PACKAGE_PRICE') {
    return validationError(
      `Precio del paquete inválido en la línea ${lineNumber}.`,
      'El precio del paquete debe ser un número entero de centavos mayor o igual a cero.',
      'Ingresa un precio válido en bolivianos.',
    )
  }
  if (error === 'INVALID_UNITS_PER_PRESENTATION') {
    return validationError(
      `Presentación inválida en la línea ${lineNumber}.`,
      'La presentación debe tener al menos 2 unidades.',
      'Corrige las unidades por presentación o elige otra presentación.',
    )
  }
  return validationError(
    `La compra de la línea ${lineNumber} es demasiado grande.`,
    'La cantidad de paquetes o el precio supera el máximo que el sistema puede calcular con exactitud.',
    'Divide la compra en partes más pequeñas.',
  )
}

/** Convierte cada línea a unidades y costo unitario, resolviendo la presentación si es por paquete. */
async function resolvePurchaseLines(
  lines: NewPurchaseLine[],
  storage: Storage,
): Promise<Result<ResolvedPurchaseLine[]>> {
  const resolved: ResolvedPurchaseLine[] = []

  for (let i = 0; i < lines.length; i++) {
    const line = lines[i]
    if (!line) continue
    const lineNumber = i + 1

    if (line.presentationId !== undefined) {
      const presentation = await storage.repositories.presentations.get(line.presentationId)
      if (!presentation) {
        return { ok: false, error: purchasePresentationNotFoundError(line.presentationId, lineNumber) }
      }
      if (!presentation.active) {
        return { ok: false, error: purchasePresentationInactiveError(presentation.name, lineNumber) }
      }
      if (presentation.productId !== line.productId) {
        return { ok: false, error: purchasePresentationProductMismatchError(lineNumber) }
      }

      const pricing = calculatePackagePricing({
        packageQuantity: line.packageQuantity,
        packagePriceCents: line.packagePriceCents,
        unitsPerPresentation: presentation.unitsPerPresentation,
      })
      if (!pricing.ok) {
        return { ok: false, error: packagePricingError(pricing.error, lineNumber) }
      }

      resolved.push({
        productId: line.productId,
        quantity: pricing.value.quantity,
        expiryDate: line.expiryDate,
        unitCostCents: pricing.value.unitCostCents,
        lineTotalCents: pricing.value.lineTotalCents,
        acceptExpired: line.acceptExpired,
        presentationId: presentation.id,
        presentationName: presentation.name,
        packageQuantity: line.packageQuantity,
        unitsPerPresentation: presentation.unitsPerPresentation,
      })
      continue
    }

    const lineTotalCents = line.quantity * line.unitCostCents
    if (!Number.isSafeInteger(lineTotalCents)) {
      return { ok: false, error: packagePricingError('PACKAGE_AMOUNT_TOO_LARGE', lineNumber) }
    }
    resolved.push({
      productId: line.productId,
      quantity: line.quantity,
      expiryDate: line.expiryDate,
      unitCostCents: line.unitCostCents,
      lineTotalCents,
      acceptExpired: line.acceptExpired,
    })
  }

  return { ok: true, value: resolved }
}

async function createPurchaseLines(
  lines: ResolvedPurchaseLine[],
  userId: Id,
  repos: Repositories,
  now: () => IsoDateTime,
  newId: () => Id,
): Promise<PurchaseLine[]> {
  const purchaseLines: PurchaseLine[] = []
  for (const line of lines) {
    const lotRes = await receiveLotIntoTx(
      {
        productId: line.productId,
        quantity: line.quantity,
        expiryDate: line.expiryDate,
        unitCostCents: line.unitCostCents,
        userId,
        acceptExpired: line.acceptExpired,
      },
      repos,
      now,
      newId,
    )
    if (!lotRes.ok) {
      throw lotRes.error
    }
    purchaseLines.push({
      productId: line.productId,
      lotId: lotRes.value.id,
      quantity: line.quantity,
      unitCostCents: line.unitCostCents,
      lineTotalCents: line.lineTotalCents,
      expiryDate: line.expiryDate,
      ...(line.presentationId === undefined
        ? {}
        : {
            presentationId: line.presentationId,
            presentationName: line.presentationName,
            packageQuantity: line.packageQuantity,
            unitsPerPresentation: line.unitsPerPresentation,
          }),
    })
  }
  return purchaseLines
}

type PreparedPurchase = {
  lines: ResolvedPurchaseLine[]
  totalCents: Cents
  paidCents: Cents
  dueDate?: IsoDate
}

export class PurchasesServiceImpl implements PurchasesService {
  private readonly now: () => IsoDateTime
  private readonly newId: () => Id

  constructor(
    private readonly storage: Storage,
    private readonly auth: AuthService,
    _inventory: InventoryService,
    options: PurchasesServiceOptions = {},
  ) {
    this.now = options.now ?? (() => new Date().toISOString())
    this.newId = options.newId ?? (() => globalThis.crypto.randomUUID())
  }

  async listSuppliers(): Promise<Supplier[]> {
    if (!this.auth.can('manage_purchases')) {
      return []
    }
    const suppliers = await this.storage.repositories.suppliers.list()
    return suppliers.sort((a, b) => a.name.localeCompare(b.name, 'es'))
  }

  async createSupplier(input: {
    name: string
    phone: string
    orderChannel: string
    notes?: string
    active?: boolean
  }): Promise<Result<Supplier>> {
    if (!this.auth.can('manage_purchases')) {
      return { ok: false, error: notAuthorizedError() }
    }

    const fieldError = validateSupplierRequiredStrings(input.name, input.phone, input.orderChannel)
    if (fieldError) {
      return { ok: false, error: fieldError }
    }

    const name = input.name.trim()
    const existingSuppliers = await this.storage.repositories.suppliers.list()
    const nameTaken = existingSuppliers.some(
      (s) => normalizeName(s.name) === normalizeName(name),
    )
    if (nameTaken) {
      return {
        ok: false,
        error: validationError(
          'Ya existe un proveedor con ese nombre.',
          'No se permiten proveedores con nombres duplicados.',
          'Usa un nombre distintivo o edita el proveedor existente.',
        ),
      }
    }

    const supplier: Supplier = {
      id: this.newId(),
      name,
      phone: input.phone.trim(),
      orderChannel: input.orderChannel.trim(),
      notes: input.notes?.trim() ?? '',
      active: input.active ?? true,
    }

    await this.storage.repositories.suppliers.put(supplier)
    return { ok: true, value: supplier }
  }

  private async validateUpdatedName(
    existingId: Id,
    existingName: string,
    newName?: string,
  ): Promise<Result<string>> {
    if (newName === undefined) return { ok: true, value: existingName }
    const trimmed = newName.trim()
    if (!trimmed) {
      return {
        ok: false,
        error: validationError(
          'El nombre del proveedor no puede estar vacío.',
          'El nombre es un dato requerido para identificar al proveedor.',
          'Ingresa un nombre válido.',
        ),
      }
    }
    if (normalizeName(trimmed) !== normalizeName(existingName)) {
      const allSuppliers = await this.storage.repositories.suppliers.list()
      const duplicate = allSuppliers.some(
        (s) => s.id !== existingId && normalizeName(s.name) === normalizeName(trimmed),
      )
      if (duplicate) {
        return {
          ok: false,
          error: validationError(
            'Ya existe otro proveedor con ese nombre.',
            'No se permiten proveedores duplicados.',
            'Usa un nombre diferente.',
          ),
        }
      }
    }
    return { ok: true, value: trimmed }
  }

  async updateSupplier(input: {
    id: Id
    name?: string
    phone?: string
    orderChannel?: string
    notes?: string
    active?: boolean
  }): Promise<Result<Supplier>> {
    if (!this.auth.can('manage_purchases')) {
      return { ok: false, error: notAuthorizedError() }
    }

    const existing = await this.storage.repositories.suppliers.get(input.id)
    if (!existing) {
      return { ok: false, error: supplierNotFoundError(input.id) }
    }

    const nameRes = await this.validateUpdatedName(existing.id, existing.name, input.name)
    if (!nameRes.ok) return nameRes

    const updatedSupplier: Supplier = {
      ...existing,
      name: nameRes.value,
      phone: input.phone !== undefined ? input.phone.trim() : existing.phone,
      orderChannel: input.orderChannel !== undefined ? input.orderChannel.trim() : existing.orderChannel,
      notes: input.notes !== undefined ? input.notes.trim() : existing.notes,
      active: input.active !== undefined ? input.active : existing.active,
    }

    await this.storage.repositories.suppliers.put(updatedSupplier)
    return { ok: true, value: updatedSupplier }
  }

  async listPurchases(supplierId?: Id): Promise<Purchase[]> {
    if (!this.auth.can('manage_purchases')) {
      return []
    }
    const all = await this.storage.repositories.purchases.list()
    const filtered = supplierId ? all.filter((p) => p.supplierId === supplierId) : all
    return filtered.sort((a, b) => b.createdAt.localeCompare(a.createdAt))
  }

  private async validatePurchaseSupplier(supplierId: Id): Promise<Result<Supplier>> {
    const supplier = await this.storage.repositories.suppliers.get(supplierId)
    if (!supplier) {
      return { ok: false, error: supplierNotFoundError(supplierId) }
    }
    if (!supplier.active) {
      return {
        ok: false,
        error: validationError(
          'El proveedor seleccionado está inactivo.',
          'No se pueden registrar compras a proveedores dados de baja.',
          'Activa el proveedor en el directorio antes de registrar la compra.',
        ),
      }
    }
    return { ok: true, value: supplier }
  }

  private validateLinesArray(lines: NewPurchaseLine[]): AppError | null {
    if (!lines || lines.length === 0) {
      return validationError(
        'La compra debe contener al menos un producto.',
        'No se puede guardar una compra vacía.',
        'Agrega al menos una línea de producto con su cantidad y costo.',
      )
    }
    for (let i = 0; i < lines.length; i++) {
      const line = lines[i]
      if (!line) continue
      const err = validateSupplierLine(line, i)
      if (err) return err
    }
    return null
  }

  /** Valida la compra completa antes de escribir y resuelve sus totales (RF-COM-03, RF-COM-08). */
  private async preparePurchase(input: NewPurchase): Promise<Result<PreparedPurchase>> {
    const supRes = await this.validatePurchaseSupplier(input.supplierId)
    if (!supRes.ok) return supRes

    const linesError = this.validateLinesArray(input.lines)
    if (linesError) return { ok: false, error: linesError }

    // Pre-valida todas las líneas antes de escribir nada:
    // producto existente, fecha real, vencimiento no pasado (salvo acceptExpired).
    const today = todayInLaPaz(new Date(this.now()))
    const lineError = await validatePurchaseLines(input.lines, this.storage, today)
    if (lineError) return { ok: false, error: lineError }

    const resolvedLines = await resolvePurchaseLines(input.lines, this.storage)
    if (!resolvedLines.ok) return resolvedLines

    const totalCents = resolvedLines.value.reduce((sum, line) => sum + line.lineTotalCents, 0)
    if (!Number.isSafeInteger(totalCents)) {
      return { ok: false, error: packagePricingError('PACKAGE_AMOUNT_TOO_LARGE', input.lines.length) }
    }

    if (input.paymentTerm === 'cash') {
      return { ok: true, value: { lines: resolvedLines.value, totalCents, paidCents: totalCents } }
    }

    const creditRes = resolveCreditPayment(input, totalCents)
    if (!creditRes.ok) return creditRes
    return {
      ok: true,
      value: {
        lines: resolvedLines.value,
        totalCents,
        paidCents: creditRes.value.paidCents,
        dueDate: creditRes.value.dueDate,
      },
    }
  }

  async registerPurchase(input: NewPurchase): Promise<Result<Purchase>> {
    if (!this.auth.can('manage_purchases')) {
      return { ok: false, error: notAuthorizedError() }
    }

    if (input.id) {
      const existingPurchase = await this.storage.repositories.purchases.get(input.id)
      if (existingPurchase) return { ok: true, value: existingPurchase }
    }

    const prepared = await this.preparePurchase(input)
    if (!prepared.ok) return prepared
    const { lines, totalCents, paidCents, dueDate } = prepared.value

    try {
      const purchase = await this.storage.transaction(async (repos) => {
        if (input.id) {
          const existingPurchase = await repos.purchases.get(input.id)
          if (existingPurchase) return existingPurchase
        }

        const purchaseLines = await createPurchaseLines(
          lines,
          input.userId,
          repos,
          this.now,
          this.newId,
        )

        const purchase: Purchase = {
          id: input.id ?? this.newId(),
          supplierId: input.supplierId,
          paymentTerm: input.paymentTerm,
          dueDate,
          lines: purchaseLines,
          totalCents,
          paidCents,
          notes: input.notes?.trim() ?? '',
          userId: input.userId,
          createdAt: this.now(),
        }

        await repos.purchases.put(purchase)
        if (input.paymentTerm === 'credit' && paidCents > 0) {
          await repos.supplierPayments.add({
            id: this.newId(),
            purchaseId: purchase.id,
            supplierId: purchase.supplierId,
            amountCents: paidCents,
            note: 'Abono inicial',
            userId: input.userId,
            paidAt: purchase.createdAt,
          })
        }

        return purchase
      })

      return { ok: true, value: purchase }
    } catch (error) {
      // SQLite (o MemoryStorage) revirtió la transacción. Devolvemos el error
      // de negocio que provocó el rollback.
      return { ok: false, error: error as AppError }
    }
  }

  async listSupplierPayments(purchaseId?: Id): Promise<SupplierPayment[]> {
    if (!this.auth.can('manage_purchases')) {
      return []
    }
    const all = await this.storage.repositories.supplierPayments.list()
    const filtered = purchaseId ? all.filter((p) => p.purchaseId === purchaseId) : all
    return filtered.sort((a, b) => a.paidAt.localeCompare(b.paidAt))
  }

  async registerSupplierPayment(input: {
    id?: Id
    purchaseId: Id
    amountCents: Cents
    note?: string
    userId: Id
  }): Promise<Result<SupplierPayment>> {
    if (!this.auth.can('manage_purchases')) {
      return { ok: false, error: notAuthorizedError() }
    }

    return await this.storage.transaction(async (repos) => {
      if (input.id) {
        const existingPayment = (await repos.supplierPayments.list()).find(
          (payment) => payment.id === input.id,
        )
        if (existingPayment) return { ok: true, value: existingPayment }
      }

      const amountError = validateSupplierPaymentAmount(input.amountCents)
      if (amountError) return { ok: false, error: amountError }

      const purchaseResult = validateSupplierPaymentPurchase(
        await repos.purchases.get(input.purchaseId),
        input.purchaseId,
        input.amountCents,
      )
      if (!purchaseResult.ok) return purchaseResult
      const purchase = purchaseResult.value

      const payment: SupplierPayment = {
        id: input.id ?? this.newId(),
        purchaseId: purchase.id,
        supplierId: purchase.supplierId,
        amountCents: input.amountCents,
        note: input.note?.trim() ?? '',
        userId: input.userId,
        paidAt: this.now(),
      }

      const updatedPurchase: Purchase = {
        ...purchase,
        paidCents: purchase.paidCents + input.amountCents,
      }

      await repos.supplierPayments.add(payment)
      await repos.purchases.put(updatedPurchase)
      return { ok: true, value: payment }
    })
  }
}

function purchaseProductNotFoundError(productId: Id, lineNumber: number): AppError {
  return {
    code: 'PURCHASE_PRODUCT_NOT_FOUND',
    what: `Producto no encontrado en la línea ${lineNumber}.`,
    why: `El producto "${productId}" de la línea ${lineNumber} no existe en este dispositivo.`,
    how: 'Crea el producto primero y luego intenta registrar la compra.',
  }
}

function purchaseInvalidDateError(date: string, lineNumber: number): AppError {
  return {
    code: 'PURCHASE_INVALID_DATE',
    what: `Fecha inválida en la línea ${lineNumber}.`,
    why: `La fecha "${date}" no es una fecha real del calendario (formato YYYY-MM-DD).`,
    how: 'Corrige la fecha de vencimiento del lote en esa línea.',
  }
}

function purchaseLotAlreadyExpiredError(expiryDate: IsoDate, today: string, lineNumber: number): AppError {
  return {
    code: 'PURCHASE_LOT_ALREADY_EXPIRED',
    what: `Lote ya vencido en la línea ${lineNumber}.`,
    why: `El lote de la línea ${lineNumber} vence el ${expiryDate} y hoy es ${today}.`,
    how: 'Si estás seguro de que quieres ingresarlo igual, marca "aceptar vencido" en esa línea.',
  }
}

/**
 * Pre-valida todas las líneas de compra antes de escribir nada:
 * producto existente, fecha real, vencimiento no pasado (salvo acceptExpired).
 * Devuelve null si todas son válidas.
 */
async function validatePurchaseLines(
  lines: NewPurchaseLine[],
  storage: Storage,
  today: IsoDate,
): Promise<AppError | null> {
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i]
    if (!line) continue
    const product = await storage.repositories.products.get(line.productId)
    if (!product) return purchaseProductNotFoundError(line.productId, i + 1)
    if (!isRealIsoDate(line.expiryDate)) return purchaseInvalidDateError(line.expiryDate, i + 1)
    if (line.expiryDate < today && !line.acceptExpired) {
      return purchaseLotAlreadyExpiredError(line.expiryDate, today, i + 1)
    }
  }
  return null
}
