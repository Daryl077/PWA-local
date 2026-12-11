import { act, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import type { Product, UserInfo } from '../../../contracts/entities'
import type { Action, AuthService, InventoryService, PurchasesService } from '../../../contracts/services'
import { createInventoryFake } from '../../inventory'
import { createPurchasesFake } from '../fake'
import { MemoryStorage } from '../testing/memory-storage'
import { PurchasesScreen } from './PurchasesScreen'

const OWNER: UserInfo = { id: 'owner-1', name: 'Dueño Local', role: 'owner', active: true }
const SELLER: UserInfo = { id: 'seller-1', name: 'Vendedor', role: 'seller', active: true }

function createAuth(user: UserInfo, actions: Action[]): Pick<AuthService, 'can' | 'currentUser'> {
  return {
    currentUser: () => user,
    can: (action) => actions.includes(action),
  }
}

describe('PurchasesScreen (RF-COM-01, RF-COM-03, RF-COM-07, R-11)', () => {
  let fakeService: PurchasesService
  let fakeInventory: InventoryService
  let products: Product[]
  let storage: MemoryStorage

  beforeEach(async () => {
    fakeInventory = createInventoryFake()
    storage = new MemoryStorage()
    fakeService = createPurchasesFake({ inventory: fakeInventory, storage })

    const cat = await fakeInventory.createCategory({ name: 'Licores', expiryAlertDays: 30 })
    if (!cat.ok) throw new Error('Failed to create category')

    const p1 = await fakeInventory.createProduct({
      name: 'Cerveza Paceña 620ml',
      categoryId: cat.value.id,
      priceCents: 1500,
      costCents: 1000,
      minStock: 10,
      isFavorite: true,
      active: true,
    })
    const p2 = await fakeInventory.createProduct({
      name: 'Singani Casa Real 750ml',
      categoryId: cat.value.id,
      priceCents: 6500,
      costCents: 4500,
      minStock: 5,
      isFavorite: false,
      active: true,
    })

    if (!p1.ok || !p2.ok) throw new Error('Failed to create products')
    products = [p1.value, p2.value]
    await storage.repositories.products.put(p1.value)
    await storage.repositories.products.put(p2.value)
  })

  it('muestra vista de acceso denegado si el usuario no tiene permiso manage_purchases', () => {
    const sellerAuth = createAuth(SELLER, ['sell', 'view_stock', 'open_own_cash'])

    render(
      <PurchasesScreen
        purchasesService={fakeService}
        inventoryService={fakeInventory}
        auth={sellerAuth}
        today="2026-11-30"
        products={products}
      />,
    )

    expect(screen.getByTestId('unauthorized-view')).toBeInTheDocument()
    expect(screen.getByText('Acceso restringido')).toBeInTheDocument()
    expect(
      screen.getByText(/Solo el Dueño tiene permisos para gestionar proveedores/),
    ).toBeInTheDocument()
  })

  it('renderiza pantalla principal, KPIs y pestañas para el Dueño', async () => {
    const ownerAuth = createAuth(OWNER, ['manage_purchases'])

    render(
      <PurchasesScreen
        purchasesService={fakeService}
        inventoryService={fakeInventory}
        auth={ownerAuth}
        today="2026-11-30"
        products={products}
      />,
    )

    await waitFor(() => {
      expect(screen.queryByTestId('loading-indicator')).not.toBeInTheDocument()
    })

    expect(screen.getByTestId('purchases-screen')).toBeInTheDocument()
    expect(screen.getByTestId('kpi-overdue')).toBeInTheDocument()
    expect(screen.getByTestId('kpi-due-soon')).toBeInTheDocument()
    expect(screen.getByTestId('kpi-total-debt')).toBeInTheDocument()
    expect(screen.getByTestId('tab-purchases')).toBeInTheDocument()
    expect(screen.getByTestId('tab-credits')).toBeInTheDocument()
    expect(screen.getByTestId('tab-suppliers')).toBeInTheDocument()
    expect(screen.getByTestId('tab-purchases')).not.toHaveTextContent('📦')
    expect(screen.getByTestId('tab-credits')).toHaveTextContent('⏳ Créditos y Abonos')
  })

  it('gestiona proveedores: crear y editar en el directorio (RF-COM-01)', async () => {
    const ownerAuth = createAuth(OWNER, ['manage_purchases'])

    render(
      <PurchasesScreen
        purchasesService={fakeService}
        inventoryService={fakeInventory}
        auth={ownerAuth}
        today="2026-11-30"
        products={products}
      />,
    )

    await waitFor(() => {
      expect(screen.queryByTestId('loading-indicator')).not.toBeInTheDocument()
    })

    // Cambiar a pestaña Proveedores
    fireEvent.click(screen.getByTestId('tab-suppliers'))
    expect(screen.getByTestId('tab-suppliers-content')).toBeInTheDocument()

    // Abrir modal de nuevo proveedor
    fireEvent.click(screen.getByTestId('btn-new-supplier'))
    expect(screen.getByTestId('supplier-modal')).toBeInTheDocument()

    // Llenar formulario
    fireEvent.change(screen.getByTestId('input-supplier-name'), {
      target: { value: 'Cervecería Boliviana' },
    })
    fireEvent.change(screen.getByTestId('input-supplier-phone'), {
      target: { value: '70011223' },
    })
    fireEvent.change(screen.getByTestId('input-supplier-channel'), {
      target: { value: 'WhatsApp' },
    })
    fireEvent.change(screen.getByTestId('input-supplier-notes'), {
      target: { value: 'Preventista los lunes' },
    })

    // Guardar
    fireEvent.click(screen.getByTestId('btn-submit-supplier'))

    // Verificar que aparece en la lista
    await waitFor(() => {
      expect(screen.getByText('Cervecería Boliviana')).toBeInTheDocument()
    })
    expect(screen.getByText(/70011223/)).toBeInTheDocument()

    // Editar proveedor
    const editBtn = screen.getByText('Editar')
    fireEvent.click(editBtn)
    expect(screen.getByTestId('supplier-modal')).toBeInTheDocument()

    fireEvent.change(screen.getByTestId('input-supplier-phone'), {
      target: { value: '79988776' },
    })
    fireEvent.click(screen.getByTestId('btn-submit-supplier'))

    await waitFor(() => {
      expect(screen.getByText(/79988776/)).toBeInTheDocument()
    })
  })

  it('registra una compra al contado e ingresa lotes (RF-COM-03)', async () => {
    const ownerAuth = createAuth(OWNER, ['manage_purchases'])

    // Crear proveedor previo
    await fakeService.createSupplier({
      name: 'CBN',
      phone: '70000000',
      orderChannel: 'WhatsApp',
    })

    render(
      <PurchasesScreen
        purchasesService={fakeService}
        inventoryService={fakeInventory}
        auth={ownerAuth}
        today="2026-11-30"
        products={products}
      />,
    )

    await waitFor(() => {
      expect(screen.queryByTestId('loading-indicator')).not.toBeInTheDocument()
    })

    // Abrir modal de nueva compra
    fireEvent.click(screen.getByTestId('btn-new-purchase'))
    expect(screen.getByTestId('purchase-modal')).toBeInTheDocument()

    // Llenar datos de compra: al contado (por defecto)
    fireEvent.change(screen.getByTestId('input-line-qty-0'), { target: { value: '10' } })
    fireEvent.change(screen.getByTestId('input-line-cost-0'), { target: { value: '12' } }) // 12 Bs
    fireEvent.change(screen.getByTestId('input-line-expiry-0'), { target: { value: '2027-04-10' } })

    // Total debe mostrar Bs 120,00
    expect(screen.getByTestId('purchase-total-display')).toHaveTextContent('Bs 120,00')

    // Guardar
    fireEvent.click(screen.getByTestId('btn-submit-purchase'))

    // Esperar guardado y visualización en la tarjeta
    await waitFor(() => {
      expect(screen.getByText('Al Contado')).toBeInTheDocument()
    })
    expect(screen.getByText('Bs 120,00')).toBeInTheDocument()
  })

  it('registra una compra por paquete y muestra las unidades que ingresan (RF-COM-08)', async () => {
    const ownerAuth = createAuth(OWNER, ['manage_purchases'])
    await fakeService.createSupplier({
      name: 'Distribuidora de cajas',
      phone: '70000001',
      orderChannel: 'WhatsApp',
    })
    const presentation = await fakeInventory.createPresentation({
      productId: products[0]!.id,
      name: 'Caja x12',
      unitsPerPresentation: 12,
      priceCents: 14400,
    })
    if (!presentation.ok) throw new Error('Failed to create presentation')
    await storage.repositories.presentations.put(presentation.value)

    render(
      <PurchasesScreen
        purchasesService={fakeService}
        inventoryService={fakeInventory}
        auth={ownerAuth}
        today="2026-11-30"
        products={products}
      />,
    )

    await waitFor(() => {
      expect(screen.queryByTestId('loading-indicator')).not.toBeInTheDocument()
    })
    fireEvent.click(screen.getByTestId('btn-new-purchase'))

    fireEvent.change(screen.getByTestId('select-line-presentation-0'), {
      target: { value: presentation.value.id },
    })
    fireEvent.change(screen.getByTestId('input-line-packages-0'), { target: { value: '5' } })
    fireEvent.change(screen.getByTestId('input-line-package-price-0'), { target: { value: '120' } })
    fireEvent.change(screen.getByTestId('input-line-expiry-0'), { target: { value: '2027-04-10' } })

    expect(screen.getByTestId('line-package-summary-0')).toHaveTextContent(
      'Ingresan 60 unidades · Bs 10,00 por unidad',
    )
    expect(screen.getByTestId('purchase-total-display')).toHaveTextContent('Bs 600,00')

    fireEvent.click(screen.getByTestId('btn-submit-purchase'))

    await waitFor(() => {
      expect(screen.getByText(/5 × Caja x12 = 60 unidades/)).toBeInTheDocument()
    })
  })

  it('sin presentaciones solo permite comprar por unidad y muestra la ayuda (RF-COM-08)', async () => {
    const ownerAuth = createAuth(OWNER, ['manage_purchases'])
    await fakeService.createSupplier({
      name: 'Proveedor sin cajas',
      phone: '70000002',
      orderChannel: 'WhatsApp',
    })

    render(
      <PurchasesScreen
        purchasesService={fakeService}
        inventoryService={fakeInventory}
        auth={ownerAuth}
        today="2026-11-30"
        products={products}
      />,
    )

    await waitFor(() => {
      expect(screen.queryByTestId('loading-indicator')).not.toBeInTheDocument()
    })
    fireEvent.click(screen.getByTestId('btn-new-purchase'))

    expect(screen.getByTestId('select-line-presentation-0')).toHaveValue('')
    expect(screen.getByTestId('line-no-presentations-0')).toHaveTextContent(
      'Crea una presentación del producto para comprar por paquete.',
    )
    expect(screen.getByTestId('input-line-qty-0')).toBeInTheDocument()
    expect(screen.queryByTestId('input-line-packages-0')).not.toBeInTheDocument()
  })

  it('conserva el id de compra al reintentar y bloquea el botón mientras guarda', async () => {
    const ownerAuth = createAuth(OWNER, ['manage_purchases'])
    await fakeService.createSupplier({
      name: 'Proveedor para reintento',
      phone: '70000000',
      orderChannel: 'WhatsApp',
    })

    const registerPurchase = vi.spyOn(fakeService, 'registerPurchase')
    let finishFirstAttempt!: (
      result: Awaited<ReturnType<PurchasesService['registerPurchase']>>,
    ) => void
    registerPurchase.mockImplementationOnce(
      () => new Promise((resolve) => { finishFirstAttempt = resolve }),
    )

    render(
      <PurchasesScreen
        purchasesService={fakeService}
        inventoryService={fakeInventory}
        auth={ownerAuth}
        today="2026-11-30"
        products={products}
      />,
    )
    await waitFor(() => expect(screen.queryByTestId('loading-indicator')).not.toBeInTheDocument())
    fireEvent.click(screen.getByTestId('btn-new-purchase'))
    fireEvent.change(screen.getByTestId('input-line-expiry-0'), {
      target: { value: '2027-04-10' },
    })
    fireEvent.click(screen.getByTestId('btn-submit-purchase'))

    const submitButton = screen.getByTestId('btn-submit-purchase')
    expect(submitButton).toBeDisabled()
    fireEvent.click(submitButton)
    expect(registerPurchase).toHaveBeenCalledTimes(1)

    await act(async () => {
      finishFirstAttempt({
        ok: false,
        error: {
          code: 'TEMPORARY_FAILURE',
          what: 'No se pudo guardar la compra.',
          why: 'El almacenamiento no respondió.',
          how: 'Intenta guardar la compra nuevamente.',
        },
      })
    })
    expect(await screen.findByText('No se pudo guardar la compra.')).toBeInTheDocument()
    await waitFor(() => expect(submitButton).not.toBeDisabled())

    const firstId = registerPurchase.mock.calls[0]?.[0].id
    expect(firstId).toBeTruthy()
    fireEvent.click(submitButton)
    await waitFor(() => expect(screen.queryByTestId('purchase-modal')).not.toBeInTheDocument())
    expect(registerPurchase).toHaveBeenCalledTimes(2)
    expect(registerPurchase.mock.calls[1]?.[0].id).toBe(firstId)
  })

  it('conserva el id del abono al reintentar y bloquea el botón mientras guarda', async () => {
    const ownerAuth = createAuth(OWNER, ['manage_purchases'])
    const supplier = await fakeService.createSupplier({
      name: 'Proveedor a crédito',
      phone: '70000000',
      orderChannel: 'WhatsApp',
    })
    if (!supplier.ok) throw new Error('No se pudo crear el proveedor de prueba')
    const product = products[0]
    if (!product) throw new Error('No hay producto de prueba')
    await fakeService.registerPurchase({
      supplierId: supplier.value.id,
      paymentTerm: 'credit',
      dueDate: '2026-12-20',
      lines: [{
        productId: product.id,
        quantity: 10,
        expiryDate: '2027-08-01',
        unitCostCents: 1000,
      }],
      userId: OWNER.id,
    })

    const registerPayment = vi.spyOn(fakeService, 'registerSupplierPayment')
    let finishFirstAttempt!: (
      result: Awaited<ReturnType<PurchasesService['registerSupplierPayment']>>,
    ) => void
    registerPayment.mockImplementationOnce(
      () => new Promise((resolve) => { finishFirstAttempt = resolve }),
    )

    render(
      <PurchasesScreen
        purchasesService={fakeService}
        inventoryService={fakeInventory}
        auth={ownerAuth}
        today="2026-11-30"
        products={products}
      />,
    )
    await waitFor(() => expect(screen.queryByTestId('loading-indicator')).not.toBeInTheDocument())
    fireEvent.click(screen.getByTestId('tab-credits'))
    fireEvent.click(screen.getByText('+ Registrar Abono'))
    fireEvent.change(screen.getByTestId('input-payment-amount'), { target: { value: '2' } })

    const submitButton = screen.getByTestId('btn-submit-payment')
    fireEvent.click(submitButton)
    expect(submitButton).toBeDisabled()
    fireEvent.click(submitButton)
    expect(registerPayment).toHaveBeenCalledTimes(1)

    await act(async () => {
      finishFirstAttempt({
        ok: false,
        error: {
          code: 'TEMPORARY_FAILURE',
          what: 'No se pudo guardar el abono.',
          why: 'El almacenamiento no respondió.',
          how: 'Intenta guardar el abono nuevamente.',
        },
      })
    })
    expect(await screen.findByText('No se pudo guardar el abono.')).toBeInTheDocument()
    await waitFor(() => expect(submitButton).not.toBeDisabled())

    const firstId = registerPayment.mock.calls[0]?.[0].id
    expect(firstId).toBeTruthy()
    fireEvent.click(submitButton)
    await waitFor(() => expect(screen.queryByTestId('payment-modal')).not.toBeInTheDocument())
    expect(registerPayment).toHaveBeenCalledTimes(2)
    expect(registerPayment.mock.calls[1]?.[0].id).toBe(firstId)
  })

  it('gestiona compras a crédito, alertas de vencimiento y abonos (RF-COM-07, R-11)', async () => {
    const ownerAuth = createAuth(OWNER, ['manage_purchases'])

    // Crear proveedor previo
    const sup = await fakeService.createSupplier({
      name: 'Distribuidora del Sur',
      phone: '71112233',
      orderChannel: 'WhatsApp',
    })
    if (!sup.ok) throw new Error('Failed to create supplier')

    // Registrar una compra a crédito con vencimiento para probar alertas
    // Compra 1: Bs 2.000 a crédito, vence 2026-11-20 (ya vencido respecto a 2026-11-30), abono inicial 500 Bs (50000 c)
    const firstProduct = products[0]
    if (!firstProduct) throw new Error('No product')

    const pRes = await fakeService.registerPurchase({
      supplierId: sup.value.id,
      paymentTerm: 'credit',
      dueDate: '2026-11-20',
      initialPaidCents: 50000,
      lines: [
        {
          productId: firstProduct.id,
          quantity: 200,
          expiryDate: '2027-08-01',
          unitCostCents: 1000,
        },
      ],
      notes: 'Factura 9812',
      userId: 'owner-1',
    })
    if (!pRes.ok) throw new Error(`Failed to register purchase: ${pRes.error.what}`)

    render(
      <PurchasesScreen
        purchasesService={fakeService}
        inventoryService={fakeInventory}
        auth={ownerAuth}
        today="2026-11-30"
        products={products}
      />,
    )

    await waitFor(() => {
      expect(screen.queryByTestId('loading-indicator')).not.toBeInTheDocument()
    })

    // Alerta de crédito vencido debe mostrar 1 cuenta
    expect(screen.getByTestId('kpi-overdue')).toHaveTextContent('1 cuenta')
    // Deuda total pendiente: 2000 - 500 = Bs 1.500,00
    expect(screen.getByTestId('kpi-total-debt')).toHaveTextContent('Bs 1.500,00')

    // Ir a pestaña Créditos
    fireEvent.click(screen.getByTestId('tab-credits'))
    expect(screen.getByTestId('tab-credits-content')).toBeInTheDocument()

    // Debe mostrar la tarjeta de crédito con badge de vencido
    expect(screen.getByText(/Vencido hace 10 días/)).toBeInTheDocument()
    expect(screen.getByText('Saldo: Bs 1.500,00')).toBeInTheDocument()
    expect(screen.getByText('Historial de abonos:')).toBeInTheDocument()
    expect(screen.getByText('+Bs 500,00')).toBeInTheDocument()

    // Abrir modal de abono
    const payBtn = screen.getByText('+ Registrar Abono')
    fireEvent.click(payBtn)
    expect(screen.getByTestId('payment-modal')).toBeInTheDocument()

    // Intentar abonar más del saldo (saldo es 1500 Bs, intentamos abonar 2000 Bs)
    fireEvent.change(screen.getByTestId('input-payment-amount'), {
      target: { value: '2000' },
    })
    fireEvent.click(screen.getByTestId('btn-submit-payment'))

    expect(screen.getByText(/El monto supera el saldo pendiente de Bs 1\.500,00/)).toBeInTheDocument()

    // Abonar monto válido de 1.000 Bs
    fireEvent.change(screen.getByTestId('input-payment-amount'), {
      target: { value: '1000' },
    })
    fireEvent.change(screen.getByTestId('input-payment-note'), {
      target: { value: 'Transferencia bancaria comprobante 123' },
    })
    fireEvent.click(screen.getByTestId('btn-submit-payment'))

    // Verificar que el saldo se actualizó a Bs 500,00
    await waitFor(() => {
      expect(screen.getByText('Saldo: Bs 500,00')).toBeInTheDocument()
    })
    expect(screen.getByText('Deuda Total a Proveedores')).toBeInTheDocument()
    expect(screen.getByTestId('kpi-total-debt')).toHaveTextContent('Bs 500,00')
  })

  it('acepta montos con coma y centavos exactos en la compra (ej. 10,50 y 12,25)', async () => {
    const ownerAuth = createAuth(OWNER, ['manage_purchases'])

    await fakeService.createSupplier({
      name: 'CBN',
      phone: '70000000',
      orderChannel: 'WhatsApp',
    })

    render(
      <PurchasesScreen
        purchasesService={fakeService}
        inventoryService={fakeInventory}
        auth={ownerAuth}
        today="2026-11-30"
        products={products}
      />,
    )

    await waitFor(() => {
      expect(screen.queryByTestId('loading-indicator')).not.toBeInTheDocument()
    })

    fireEvent.click(screen.getByTestId('btn-new-purchase'))
    fireEvent.change(screen.getByTestId('input-line-qty-0'), { target: { value: '2' } })
    fireEvent.change(screen.getByTestId('input-line-cost-0'), { target: { value: '10,50' } })
    fireEvent.change(screen.getByTestId('input-line-expiry-0'), { target: { value: '2027-04-10' } })

    fireEvent.click(screen.getByTestId('btn-add-line'))
    fireEvent.change(screen.getByTestId('input-line-qty-1'), { target: { value: '1' } })
    fireEvent.change(screen.getByTestId('input-line-cost-1'), { target: { value: '12,25' } })
    fireEvent.change(screen.getByTestId('input-line-expiry-1'), { target: { value: '2027-05-01' } })

    // 2 x Bs 10,50 + 1 x Bs 12,25 = Bs 33,25
    expect(screen.getByTestId('purchase-total-display')).toHaveTextContent('Bs 33,25')

    fireEvent.click(screen.getByTestId('btn-submit-purchase'))

    await waitFor(() => {
      expect(screen.getByText('Bs 33,25')).toBeInTheDocument()
    })

    const firstProduct = products[0]
    if (!firstProduct) throw new Error('No product')
    const stockMovements = await storage.repositories.stockMovements.list()
    expect(
      stockMovements
        .filter((movement) => movement.productId === firstProduct.id)
        .reduce(
          (total, movement) =>
            movement.type === 'receipt' ? total + movement.quantity : total,
          0,
        ),
    ).toBe(3)
  })

  it('permite abonos con centavos exactos que no son múltiplos de 0,50 (ej. 12,25)', async () => {
    const ownerAuth = createAuth(OWNER, ['manage_purchases'])

    const sup = await fakeService.createSupplier({
      name: 'Distribuidora del Sur',
      phone: '71112233',
      orderChannel: 'WhatsApp',
    })
    if (!sup.ok) throw new Error('Failed to create supplier')

    const firstProduct = products[0]
    if (!firstProduct) throw new Error('No product')

    const pRes = await fakeService.registerPurchase({
      supplierId: sup.value.id,
      paymentTerm: 'credit',
      dueDate: '2026-12-15',
      initialPaidCents: 0,
      lines: [
        {
          productId: firstProduct.id,
          quantity: 10,
          expiryDate: '2027-08-01',
          unitCostCents: 1000,
        },
      ],
      userId: 'owner-1',
    })
    if (!pRes.ok) throw new Error(`Failed to register purchase: ${pRes.error.what}`)

    render(
      <PurchasesScreen
        purchasesService={fakeService}
        inventoryService={fakeInventory}
        auth={ownerAuth}
        today="2026-11-30"
        products={products}
      />,
    )

    await waitFor(() => {
      expect(screen.queryByTestId('loading-indicator')).not.toBeInTheDocument()
    })

    fireEvent.click(screen.getByTestId('tab-credits'))
    expect(screen.getByText('Saldo: Bs 100,00')).toBeInTheDocument()

    fireEvent.click(screen.getByText('+ Registrar Abono'))
    fireEvent.change(screen.getByTestId('input-payment-amount'), {
      target: { value: '12,25' },
    })
    fireEvent.click(screen.getByTestId('btn-submit-payment'))

    await waitFor(() => {
      expect(screen.getByText('Saldo: Bs 87,75')).toBeInTheDocument()
    })
    expect(screen.getByText('+Bs 12,25')).toBeInTheDocument()
    expect(screen.getByTestId('kpi-total-debt')).toHaveTextContent('Bs 87,75')
  })

  it('muestra acceso denegado cuando no se recibe auth', async () => {
    render(
      <PurchasesScreen
        purchasesService={fakeService}
        inventoryService={fakeInventory}
        today="2026-11-30"
        products={products}
      />,
    )

    expect(screen.getByTestId('unauthorized-view')).toBeInTheDocument()
    expect(screen.queryByTestId('purchases-screen')).not.toBeInTheDocument()
  })
})
