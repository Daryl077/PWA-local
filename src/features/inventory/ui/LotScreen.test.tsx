import { fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'

import type { AppError } from '../../../contracts/common'
import type { Lot, Product, StockMovement, UserInfo } from '../../../contracts/entities'
import type { Action, AuthService, InventoryService } from '../../../contracts/services'
import { LotScreen } from './LotScreen'

const OWNER: UserInfo = { id: 'owner-1', name: 'Ana', role: 'owner', active: true }
const SELLER: UserInfo = { id: 'seller-1', name: 'Luis', role: 'seller', active: true }

const PRODUCT: Product = {
  id: 'prod-1',
  name: 'Cerveza 620 ml',
  categoryId: 'cat-1',
  priceCents: 1500,
  costCents: 800,
  minStock: 5,
  isFavorite: false,
  active: true,
}

const SECOND_PRODUCT: Product = {
  ...PRODUCT,
  id: 'prod-2',
  name: 'Vino tinto',
}

const LOT: Lot = {
  id: 'lot-1',
  productId: PRODUCT.id,
  expiryDate: '2026-12-10',
  unitCostCents: 800,
  receivedAt: '2026-11-01T10:00:00.000Z',
}

const SECOND_LOT: Lot = {
  ...LOT,
  id: 'lot-2',
  productId: SECOND_PRODUCT.id,
  expiryDate: '2027-01-10',
  unitCostCents: 950,
}

const NEW_LOT: Lot = {
  id: 'lot-new',
  productId: PRODUCT.id,
  expiryDate: '2026-12-20',
  unitCostCents: 1250,
  receivedAt: '2026-11-20T12:00:00.000Z',
}

const WASTE: StockMovement = {
  type: 'waste',
  id: 'movement-waste',
  productId: PRODUCT.id,
  lotId: LOT.id,
  occurredAt: '2026-11-20T12:00:00.000Z',
  userId: OWNER.id,
  quantity: 2,
  reason: 'expired',
  lossCents: 1600,
}

const ADJUSTMENT: StockMovement = {
  type: 'adjustment',
  id: 'movement-adjustment',
  productId: PRODUCT.id,
  lotId: LOT.id,
  occurredAt: '2026-11-20T12:00:00.000Z',
  userId: OWNER.id,
  delta: -2,
  reason: 'Conteo físico',
}

const SERVICE_ERROR: AppError = {
  code: 'INSUFFICIENT_STOCK',
  what: 'No se pudo registrar la merma.',
  why: 'Solo quedan 1 unidades en el lote y quieres dar de baja 2.',
  how: 'Revisa el stock del lote o pide un ajuste al dueño.',
}

type TestAuth = Pick<AuthService, 'can' | 'currentUser'>

function createAuth(user: UserInfo, actions: Action[]): TestAuth {
  return {
    currentUser: () => user,
    can: (action) => actions.includes(action),
  }
}

type ScreenInventory = Pick<
  InventoryService,
  'getStock' | 'listExpiringLots' | 'receiveLot' | 'registerWaste' | 'adjustStock' |
  'editLot' | 'getLotPresentationComboSoldUnits'
>

function createInventory(overrides: Partial<ScreenInventory> = {}): ScreenInventory {
  const inventory: ScreenInventory = {
    getStock: async () => 5,
    listExpiringLots: async () => [],
    registerWaste: async () => ({ ok: true, value: WASTE }),
    receiveLot: async () => ({ ok: true, value: NEW_LOT }),
    adjustStock: async () => ({ ok: true, value: ADJUSTMENT }),
    editLot: async (input) => ({ ok: true, value: { ...LOT, ...input } }),
    getLotPresentationComboSoldUnits: async () => 0,
  }

  return { ...inventory, ...overrides }
}

function renderScreen(options: {
  auth?: TestAuth
  inventoryService?: ScreenInventory
  loadsLots?: Lot[]
  products?: Product[]
  loadLots?: (productId: string) => Promise<Lot[]>
} = {}) {
  const loadLots = options.loadLots
    ? vi.fn(options.loadLots)
    : vi.fn(async () => options.loadsLots ?? [LOT])

  render(
    <LotScreen
      inventoryService={options.inventoryService ?? createInventory()}
      auth={options.auth ?? createAuth(OWNER, ['receive_lot', 'adjust_stock', 'register_waste', 'view_costs', 'edit_lots'])}
      products={options.products ?? [PRODUCT]}
      today="2026-11-20"
      loadLots={loadLots}
    />,
  )

  return { loadLots }
}

describe('LotScreen', () => {
  it('carga stock, lotes y próximos vencimientos del producto (RF-INV-02, RF-INV-04)', async () => {
    const getStock = vi.fn(async () => 5)
    const listExpiringLots = vi.fn(async () => [
      {
        lotId: LOT.id,
        productId: PRODUCT.id,
        productName: PRODUCT.name,
        expiryDate: LOT.expiryDate,
        daysLeft: 20,
        unitCostCents: LOT.unitCostCents,
      },
    ])
    const inventoryService = createInventory({ getStock, listExpiringLots })
    const { loadLots } = renderScreen({ inventoryService })

    expect(await screen.findByText('Stock disponible: 5 unidades')).toBeInTheDocument()
    expect(screen.getByText(/10\/12\/2026/)).toBeInTheDocument()
    expect(screen.getByText('Por vencer')).toBeInTheDocument()
    expect(loadLots).toHaveBeenCalledWith(PRODUCT.id)
    expect(getStock).toHaveBeenCalledWith(PRODUCT.id, '2026-11-20')
    expect(listExpiringLots).toHaveBeenCalledWith('2026-11-20', 'owner')
  })

  it('el Dueño ve el ingreso, la merma y el ajuste', async () => {
    renderScreen()

    expect(await screen.findByRole('button', { name: 'Registrar ingreso' })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: /Merma/ })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: /Ajuste/ })).toBeInTheDocument()
    expect(screen.getByText('Costo unitario: Bs 8,00')).toBeInTheDocument()
  })

  it('el Vendedor consulta stock y lotes, sin ingresos, mermas, ajustes ni costos', async () => {
    renderScreen({ auth: createAuth(SELLER, ['view_stock']) })

    expect(await screen.findByText('Stock disponible: 5 unidades')).toBeInTheDocument()
    expect(screen.getByText(/10\/12\/2026/)).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Registrar ingreso' })).not.toBeInTheDocument()
    expect(screen.queryByRole('button', { name: /Merma/ })).not.toBeInTheDocument()
    expect(screen.queryByRole('button', { name: /Ajuste/ })).not.toBeInTheDocument()
    expect(screen.queryByText(/Costo unitario/)).not.toBeInTheDocument()
    expect(screen.queryByRole('button', { name: /Editar lote/ })).not.toBeInTheDocument()
  })

  it('pide confirmación si se editará un lote vendido en presentación o combo', async () => {
    const editLot = vi.fn(async (input: Parameters<InventoryService['editLot']>[0]) => ({
      ok: true as const, value: { ...LOT, ...input },
    }))
    const inventoryService = createInventory({
      editLot,
      getLotPresentationComboSoldUnits: vi.fn(async () => 5),
    })
    renderScreen({ inventoryService })

    fireEvent.click(await screen.findByRole('button', { name: /Editar lote/ }))
    const editForm = within(await screen.findByRole('region', { name: 'Editar lote' }))
    fireEvent.change(editForm.getByLabelText('Costo unitario (Bs)'), { target: { value: '10,50' } })
    fireEvent.change(editForm.getByLabelText('Fecha de vencimiento'), { target: { value: '2028-01-31' } })
    fireEvent.click(screen.getByRole('button', { name: 'Guardar cambios' }))

    expect(await screen.findByText('Ya se vendieron 5 unidades de este lote en cajas o combos. Su ganancia cambiará con el nuevo costo.')).toBeInTheDocument()
    expect(editLot).not.toHaveBeenCalled()

    fireEvent.click(screen.getByRole('button', { name: 'Confirmar cambio' }))
    await waitFor(() => expect(editLot).toHaveBeenCalledWith({
      lotId: LOT.id, unitCostCents: 1050, expiryDate: '2028-01-31',
    }))
  })

  it('edita sin advertencia cuando no se vendió por presentación ni combo', async () => {
    const editLot = vi.fn(async (input: Parameters<InventoryService['editLot']>[0]) => ({
      ok: true as const, value: { ...LOT, ...input },
    }))
    renderScreen({ inventoryService: createInventory({ editLot }) })

    fireEvent.click(await screen.findByRole('button', { name: /Editar lote/ }))
    const editForm = within(await screen.findByRole('region', { name: 'Editar lote' }))
    fireEvent.change(editForm.getByLabelText('Costo unitario (Bs)'), { target: { value: '10,50' } })
    fireEvent.click(screen.getByRole('button', { name: 'Guardar cambios' }))

    await waitFor(() => expect(editLot).toHaveBeenCalledWith({
      lotId: LOT.id, unitCostCents: 1050, expiryDate: LOT.expiryDate,
    }))
    expect(screen.queryByText(/Su ganancia cambiará con el nuevo costo/)).not.toBeInTheDocument()
  })

  it('pide las alertas con el rol del Vendedor y no muestra costos (RF-SEG-02)', async () => {
    const listExpiringLots = vi.fn(async () => [
      {
        lotId: LOT.id,
        productId: PRODUCT.id,
        productName: PRODUCT.name,
        expiryDate: LOT.expiryDate,
        daysLeft: 20,
        unitCostCents: null,
      },
    ])
    renderScreen({
      auth: createAuth(SELLER, ['view_stock']),
      inventoryService: createInventory({ listExpiringLots }),
    })

    expect(await screen.findByText('Stock disponible: 5 unidades')).toBeInTheDocument()
    expect(listExpiringLots).toHaveBeenCalledWith('2026-11-20', 'seller')
    expect(screen.queryByText(/Costo unitario/)).not.toBeInTheDocument()
  })

  it('registra el ingreso con el usuario actual (RF-INV-03)', async () => {
    const receiveLot = vi.fn(async () => ({ ok: true as const, value: NEW_LOT }))
    renderScreen({ inventoryService: createInventory({ receiveLot }) })

    fireEvent.change(await screen.findByLabelText('Cantidad'), { target: { value: '3' } })
    fireEvent.change(screen.getByLabelText('Fecha de vencimiento'), {
      target: { value: '2026-12-20' },
    })
    fireEvent.change(screen.getByLabelText('Costo unitario (Bs)'), {
      target: { value: '12,50' },
    })
    fireEvent.click(screen.getByRole('button', { name: 'Registrar ingreso' }))

    expect(await screen.findByText('Ingreso registrado.')).toBeInTheDocument()
    expect(receiveLot).toHaveBeenCalledWith({
      productId: PRODUCT.id,
      quantity: 3,
      expiryDate: '2026-12-20',
      unitCostCents: 1250,
      userId: OWNER.id,
    })
    expect(screen.getByText(/20\/12\/2026/)).toBeInTheDocument()
  })

  it('liga el ingreso al producto consultado y limpia los datos al cambiarlo', async () => {
    const newLot: Lot = {
      ...NEW_LOT,
      id: 'lot-new-second',
      productId: SECOND_PRODUCT.id,
      expiryDate: '2027-01-20',
    }
    const receiveLot = vi.fn(async () => ({ ok: true as const, value: newLot }))
    const inventoryService = createInventory({ receiveLot })
    const { loadLots } = renderScreen({
      inventoryService,
      products: [PRODUCT, SECOND_PRODUCT],
      loadLots: async (productId) => productId === PRODUCT.id ? [LOT] : [SECOND_LOT],
    })

    expect(await screen.findByLabelText('Producto a consultar')).toHaveValue(PRODUCT.id)
    fireEvent.change(screen.getByLabelText('Cantidad'), { target: { value: '0' } })
    fireEvent.change(screen.getByLabelText('Fecha de vencimiento'), { target: { value: '2027-01-20' } })
    fireEvent.change(screen.getByLabelText('Costo unitario (Bs)'), { target: { value: '12,50' } })
    fireEvent.click(screen.getByRole('button', { name: 'Registrar ingreso' }))
    expect(await screen.findByRole('alert')).toHaveTextContent('Escribe una cantidad entera mayor que cero.')

    fireEvent.change(screen.getByLabelText('Producto a consultar'), { target: { value: SECOND_PRODUCT.id } })
    expect(await screen.findByRole('heading', { name: SECOND_PRODUCT.name })).toBeInTheDocument()
    expect(screen.queryByRole('alert')).not.toBeInTheDocument()
    expect(screen.queryByLabelText('Producto')).not.toBeInTheDocument()
    expect(screen.getByText(`Producto: ${SECOND_PRODUCT.name}`)).toBeInTheDocument()
    expect(screen.getByLabelText('Cantidad')).toHaveValue(null)
    expect(screen.getByLabelText('Fecha de vencimiento')).toHaveValue('')
    expect(screen.getByLabelText('Costo unitario (Bs)')).toHaveValue('')

    fireEvent.change(screen.getByLabelText('Cantidad'), { target: { value: '2' } })
    fireEvent.change(screen.getByLabelText('Fecha de vencimiento'), { target: { value: '2027-01-20' } })
    fireEvent.change(screen.getByLabelText('Costo unitario (Bs)'), { target: { value: '12,50' } })
    fireEvent.click(screen.getByRole('button', { name: 'Registrar ingreso' }))

    expect(await screen.findByText('Ingreso registrado.')).toBeInTheDocument()
    expect(receiveLot).toHaveBeenCalledWith({
      productId: SECOND_PRODUCT.id,
      quantity: 2,
      expiryDate: '2027-01-20',
      unitCostCents: 1250,
      userId: OWNER.id,
    })
    expect(await screen.findByText(/20\/01\/2027/)).toBeInTheDocument()
    expect(loadLots).toHaveBeenCalledWith(SECOND_PRODUCT.id)
  })

  it.each(['waste', 'adjust', 'edit'] as const)(
    'cierra el formulario de %s al cambiar el producto consultado', async (mode) => {
      renderScreen({
        products: [PRODUCT, SECOND_PRODUCT],
        loadLots: async (productId) => productId === PRODUCT.id ? [LOT] : [SECOND_LOT],
      })

      if (mode === 'waste') {
        fireEvent.click(await screen.findByRole('button', { name: /Merma/ }))
        fireEvent.change(screen.getByLabelText('Cantidad de la merma'), { target: { value: '4' } })
      } else if (mode === 'adjust') {
        fireEvent.click(await screen.findByRole('button', { name: /Ajuste/ }))
        fireEvent.change(screen.getByLabelText('Cambio de unidades'), { target: { value: '-4' } })
      } else {
        fireEvent.click(await screen.findByRole('button', { name: /Editar lote/ }))
        const editForm = within(await screen.findByRole('region', { name: 'Editar lote' }))
        fireEvent.change(editForm.getByLabelText('Costo unitario (Bs)'), { target: { value: '15,00' } })
      }

      fireEvent.change(screen.getByLabelText('Producto a consultar'), { target: { value: SECOND_PRODUCT.id } })
      expect(await screen.findByRole('heading', { name: SECOND_PRODUCT.name })).toBeInTheDocument()
      expect(screen.queryByRole('heading', { name: 'Registrar merma' })).not.toBeInTheDocument()
      expect(screen.queryByRole('heading', { name: 'Ajustar lote' })).not.toBeInTheDocument()
      expect(screen.queryByRole('region', { name: 'Editar lote' })).not.toBeInTheDocument()
      expect(screen.queryByLabelText('Cantidad de la merma')).not.toBeInTheDocument()
      expect(screen.queryByLabelText('Cambio de unidades')).not.toBeInTheDocument()
    },
  )

  it('registra una merma con motivo (RF-INV-05)', async () => {
    const registerWaste = vi.fn(async () => ({ ok: true as const, value: WASTE }))
    renderScreen({ inventoryService: createInventory({ registerWaste }) })

    fireEvent.click(await screen.findByRole('button', { name: /Merma/ }))
    expect(screen.getByRole('heading', { name: 'Registrar merma' })).toBeInTheDocument()

    fireEvent.change(screen.getByLabelText('Cantidad de la merma'), { target: { value: '2' } })
    fireEvent.change(screen.getByLabelText('Motivo'), { target: { value: 'expired' } })
    fireEvent.click(screen.getByRole('button', { name: 'Guardar merma' }))

    expect(registerWaste).toHaveBeenCalledWith({
      lotId: LOT.id,
      quantity: 2,
      reason: 'expired',
      userId: OWNER.id,
    })
    expect(
      await screen.findByRole('button', { name: 'Registrar ingreso' }),
    ).toBeInTheDocument()
    expect(screen.queryByRole('heading', { name: 'Registrar merma' })).not.toBeInTheDocument()
  })

  it('muestra el AppError cuando la merma supera el stock del lote', async () => {
    const registerWaste = vi.fn(async () => ({ ok: false as const, error: SERVICE_ERROR }))
    renderScreen({ inventoryService: createInventory({ registerWaste }) })

    fireEvent.click(await screen.findByRole('button', { name: /Merma/ }))
    fireEvent.change(screen.getByLabelText('Cantidad de la merma'), { target: { value: '2' } })
    fireEvent.click(screen.getByRole('button', { name: 'Guardar merma' }))

    expect(await screen.findByRole('alert')).toHaveTextContent(
      'Solo quedan 1 unidades en el lote y quieres dar de baja 2.',
    )
  })

  it('registra un ajuste de stock (RF-INV-05)', async () => {
    const adjustStock = vi.fn(async () => ({ ok: true as const, value: ADJUSTMENT }))
    renderScreen({ inventoryService: createInventory({ adjustStock }) })

    fireEvent.click(await screen.findByRole('button', { name: /Ajuste/ }))
    expect(screen.getByRole('heading', { name: 'Ajustar lote' })).toBeInTheDocument()

    fireEvent.change(screen.getByLabelText('Cambio de unidades'), { target: { value: '-2' } })
    fireEvent.change(screen.getByLabelText('Motivo del ajuste'), {
      target: { value: 'Conteo físico' },
    })
    fireEvent.click(screen.getByRole('button', { name: 'Guardar ajuste' }))

    expect(adjustStock).toHaveBeenCalledWith({
      lotId: LOT.id,
      delta: -2,
      reason: 'Conteo físico',
      userId: OWNER.id,
    })
    await waitFor(() =>
      expect(screen.queryByRole('heading', { name: 'Ajustar lote' })).not.toBeInTheDocument(),
    )
  })

  it('consulta el primer producto activo cuando llega después del primer render', async () => {
    const getStock = vi.fn(async () => 5)
    const inventoryService = createInventory({ getStock })
    const loadLots = vi.fn(async () => [LOT])
    const auth = createAuth(OWNER, ['receive_lot', 'view_costs'])
    const { rerender } = render(
      <LotScreen
        inventoryService={inventoryService}
        auth={auth}
        products={[]}
        today="2026-11-20"
        loadLots={loadLots}
      />,
    )

    expect(screen.getByText('No hay productos activos para consultar.')).toBeInTheDocument()

    rerender(
      <LotScreen
        inventoryService={inventoryService}
        auth={auth}
        products={[PRODUCT]}
        today="2026-11-20"
        loadLots={loadLots}
      />,
    )

    expect(await screen.findByText('Stock disponible: 5 unidades')).toBeInTheDocument()
    expect(getStock).toHaveBeenCalledWith(PRODUCT.id, '2026-11-20')
  })

  it('muestra estado vacío cuando el producto no tiene lotes', async () => {
    renderScreen({ loadsLots: [] })

    expect(await screen.findByText('Este producto todavía no tiene lotes.')).toBeInTheDocument()
  })

  it('muestra un error si el servicio no puede cargar el inventario', async () => {
    const inventoryService = createInventory({
      getStock: async () => {
        throw new Error('falló IndexedDB')
      },
    })
    renderScreen({ inventoryService })

    expect(await screen.findByRole('alert')).toHaveTextContent('No se pudo cargar el inventario.')
  })
})
