import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'

import type { IsoDate, Result } from '../../../contracts/common'
import type { CashSession, Combo, Product, ProductImage, ProductPresentation, Sale } from '../../../contracts/entities'
import type { ComboAvailability, NewSale, SalesService } from '../../../contracts/services'
import { createSalesFake } from '../fake'
import { SalesScreen } from './sales-screen'

afterEach(() => {
  vi.useRealTimers()
  vi.unstubAllGlobals()
})

const OPEN_SESSION: CashSession = {
  id: 'session-1',
  sellerId: 'seller-1',
  openedAt: '2026-12-01T12:00:00.000Z',
  openingFloatCents: 0,
}

const PRODUCTS: Product[] = [
  {
    id: 'cerveza',
    name: 'Cerveza Paceña',
    categoryId: 'cat-cervezas',
    priceCents: 700,
    costCents: 400,
    minStock: 6,
    isFavorite: true,
    active: true,
  },
  {
    id: 'vino',
    name: 'Vino Tinto',
    categoryId: 'cat-vinos',
    priceCents: 2500,
    costCents: 1800,
    minStock: 2,
    isFavorite: false,
    active: true,
  },
  {
    id: 'inactivo',
    name: 'Producto descontinuado',
    categoryId: 'cat-otros',
    priceCents: 1000,
    costCents: 500,
    minStock: 0,
    isFavorite: false,
    active: false,
  },
]

const PRESENTATION: ProductPresentation = {
  id: 'caja-cerveza', productId: 'cerveza', name: 'Caja x12', unitsPerPresentation: 12,
  priceCents: 15_000, active: true,
}

const COMBO: Combo = {
  id: 'combo-fiesta', name: 'Combo fiesta', priceCents: 3_000, active: true,
  components: [{ productId: 'cerveza', quantity: 1 }, { productId: 'vino', quantity: 1 }],
}

function renderScreen(options: {
  openSession?: CashSession | null
  presentations?: ProductPresentation[]
  combos?: Combo[]
  stock?: Record<string, number>
  saleError?: boolean
  imageBase64?: string | null
  products?: Product[]
} = {}) {
  const presentations = options.presentations ?? []
  const combos = options.combos ?? []
  const stock: Record<string, number> = { cerveza: 20, vino: 10, ...options.stock }
  const products = options.products ?? PRODUCTS
  const getProductImage = vi.fn(async (productId: string) => options.imageBase64 && productId === 'cerveza' ? {
    id: productId, productId, mimeType: 'image/jpeg' as const, dataBase64: options.imageBase64,
    createdAt: '2026-12-01T12:00:00.000Z',
  } satisfies ProductImage : null)
  const sales = createSalesFake({
    pricesByProductId: { cerveza: 700, vino: 2500 },
    presentationsById: Object.fromEntries(presentations.map((item) => [item.id, item])),
    combosById: Object.fromEntries(combos.map((item) => [item.id, item])),
    now: () => '2026-12-01T15:00:00.000Z',
  })
  const registerSale = vi.fn(async (sale: NewSale, today: IsoDate): Promise<Result<Sale>> => {
    if (options.saleError) return { ok: false, error: {
      code: 'INSUFFICIENT_STOCK',
      what: 'No se pudo registrar la venta.',
      why: 'Falta 1 unidad de Cerveza Paceña.',
      how: 'Pide al Dueño que ingrese stock y vuelve a intentar.',
    } }
    const result = await sales.registerSale(sale, today)
    if (result.ok) {
      for (const line of sale.lines) {
        if (line.type === 'presentation') {
          const presentation = presentations.find((item) => item.id === line.presentationId)
          if (presentation) stock[presentation.productId] = (stock[presentation.productId] ?? 0) - presentation.unitsPerPresentation * line.quantity
        } else if (line.type === 'combo') {
          const combo = combos.find((item) => item.id === line.comboId)
          combo?.components.forEach((component) => {
            stock[component.productId] = (stock[component.productId] ?? 0) - component.quantity * line.quantity
          })
        } else {
          stock[line.productId] = (stock[line.productId] ?? 0) - line.quantity
        }
      }
    }
    return result
  })

  const { unmount, container } = render(
    <SalesScreen
      inventoryService={{
        listProducts: async () => products,
        getProductImage,
        getStock: async (productId) => stock[productId] ?? 0,
        listPresentations: async (productId) => presentations.filter((item) => item.active && (!productId || item.productId === productId)),
        listCombos: async () => combos,
        getComboAvailability: async (comboId): Promise<Result<ComboAvailability>> => {
          const combo = combos.find((item) => item.id === comboId)
          const availableQuantity = combo?.components.reduce((available, component) =>
            Math.min(available, Math.floor((stock[component.productId] ?? 0) / component.quantity)), Number.MAX_SAFE_INTEGER) ?? 0
          return { ok: true, value: { comboId, availableQuantity } }
        },
      }}
      salesService={{ registerSale }}
      cashService={{
        getOpenSession: async () =>
          options.openSession === undefined ? OPEN_SESSION : options.openSession,
      }}
      sellerId="seller-1"
      today="2026-12-01"
    />,
  )

  return { registerSale, stock, unmount, container, getProductImage }
}

async function addProduct(name: string, times = 1) {
  const button = await screen.findByRole('button', { name: `Agregar ${name}` })
  for (let index = 0; index < times; index += 1) fireEvent.click(button)
}

describe('SalesScreen', () => {
  it('muestra favoritos, buscador y el catálogo sin métodos de pago no admitidos', async () => {
    renderScreen()

    expect(await screen.findByRole('heading', { level: 1, name: 'Vender' })).toBeInTheDocument()
    expect(await screen.findByRole('heading', { level: 2, name: 'Productos' })).toBeInTheDocument()
    expect(screen.getByRole('heading', { name: 'Favoritos' })).toBeInTheDocument()
    expect(screen.getByRole('heading', { name: 'Más productos' })).toBeInTheDocument()
    expect(screen.getByLabelText('Buscar producto o combo')).toBeInTheDocument()
    expect(screen.getByText('Cerveza Paceña')).toBeInTheDocument()
    expect(screen.getByText('Stock: 20 disponibles')).toBeInTheDocument()
    expect(screen.getByText('Vino Tinto')).toBeInTheDocument()
    expect(screen.queryByText('Producto descontinuado')).not.toBeInTheDocument()
    expect(screen.queryByText('Tarjeta')).not.toBeInTheDocument()
  })

  it('filtra los productos con el buscador', async () => {
    renderScreen()
    await screen.findByText('Cerveza Paceña')

    fireEvent.change(screen.getByLabelText('Buscar producto o combo'), { target: { value: 'vino' } })

    expect(screen.queryByText('Cerveza Paceña')).not.toBeInTheDocument()
    expect(screen.getByText('Vino Tinto')).toBeInTheDocument()
  })

  it('muestra la imagen del producto cuando existe y el reemplazo neutro cuando falta (RF-INV-09)', async () => {
    const withImage = renderScreen({ imageBase64: 'QUJD' })
    expect(await screen.findByRole('img', { name: 'Cerveza Paceña' })).toHaveAttribute(
      'src', 'data:image/jpeg;base64,QUJD',
    )
    withImage.unmount()

    renderScreen()
    await screen.findByText('Cerveza Paceña')
    expect(screen.queryByRole('img', { name: 'Cerveza Paceña' })).not.toBeInTheDocument()
    expect(screen.getByText('C')).toBeInTheDocument()
  })

  it('carga las imágenes solo al acercarse a la pantalla con un catálogo de 200 productos', async () => {
    const observers: Array<{ callback: IntersectionObserverCallback; target?: Element }> = []
    class MockIntersectionObserver {
      constructor(readonly callback: IntersectionObserverCallback) { observers.push({ callback }) }
      observe(target: Element) { observers.at(-1)!.target = target }
      disconnect() {}
      unobserve() {}
      takeRecords() { return [] }
      readonly root = null
      readonly rootMargin = '160px'
      readonly thresholds = [0]
    }
    vi.stubGlobal('IntersectionObserver', MockIntersectionObserver)
    const products = Array.from({ length: 200 }, (_, index): Product => ({
      id: `product-${index}`, name: `Producto ${index}`, categoryId: 'category-1', priceCents: 100,
      costCents: 50, minStock: 0, isFavorite: false, active: true,
    }))
    const start = performance.now()
    const { getProductImage } = renderScreen({ products, imageBase64: 'QUJD' })
    const renderMilliseconds = performance.now() - start

    expect(await screen.findByText('Producto 199')).toBeInTheDocument()
    expect(renderMilliseconds).toBeLessThan(1000)
    await waitFor(() => expect(observers[0]?.target).toBeDefined())
    expect(getProductImage).not.toHaveBeenCalled()
    const firstObserver = observers[0]!
    firstObserver.callback([{ isIntersecting: true, target: firstObserver.target! } as IntersectionObserverEntry], {} as IntersectionObserver)
    await waitFor(() => expect(getProductImage).toHaveBeenCalledTimes(1))
  })

  it('vende una caja de 12 unidades y refleja la baja de stock (RF-INV-08)', async () => {
    const { registerSale, stock } = renderScreen({ presentations: [PRESENTATION] })
    fireEvent.click(await screen.findByRole('button', { name: 'Elegir presentación de Cerveza Paceña' }))
    await screen.findByRole('group', { name: 'Presentaciones de Cerveza Paceña' })
    fireEvent.click(screen.getByRole('button', { name: 'Agregar Caja x12 Bs 150,00' }))
    fireEvent.change(screen.getByLabelText('Efectivo recibido (Bs)'), { target: { value: '150' } })
    fireEvent.click(screen.getByRole('button', { name: 'Cobrar' }))

    expect(await screen.findByText('Venta de Bs 150,00 registrada.')).toBeInTheDocument()
    expect(registerSale).toHaveBeenCalledWith(expect.objectContaining({
      lines: [{ type: 'presentation', presentationId: PRESENTATION.id, quantity: 1 }],
    }), '2026-12-01')
    expect(stock.cerveza).toBe(8)
  })

  it('vende un combo y descuenta cada componente', async () => {
    const { registerSale, stock } = renderScreen({ combos: [COMBO] })
    fireEvent.click(await screen.findByRole('tab', { name: 'Combos' }))
    fireEvent.click(screen.getByRole('button', { name: 'Agregar Combo fiesta' }))
    fireEvent.change(screen.getByLabelText('Efectivo recibido (Bs)'), { target: { value: '30' } })
    fireEvent.click(screen.getByRole('button', { name: 'Cobrar' }))

    expect(await screen.findByText('Venta de Bs 30,00 registrada.')).toBeInTheDocument()
    expect(registerSale).toHaveBeenCalledWith(expect.objectContaining({
      lines: [{ type: 'combo', comboId: COMBO.id, quantity: 1 }],
    }), '2026-12-01')
    expect(stock).toMatchObject({ cerveza: 19, vino: 9 })
  })

  it('no permite agregar un combo si uno de sus componentes no tiene stock', async () => {
    renderScreen({ combos: [COMBO], stock: { vino: 0 } })
    fireEvent.click(await screen.findByRole('tab', { name: 'Combos' }))

    expect(screen.getByRole('button', { name: 'Agregar Combo fiesta' })).toBeDisabled()
    expect(screen.getByText(/Sin stock de Vino Tinto/i)).toBeInTheDocument()
  })

  it('muestra qué pasó con el stock insuficiente y cómo resolverlo', async () => {
    renderScreen({ saleError: true })
    await addProduct('Cerveza Paceña')
    fireEvent.change(screen.getByLabelText('Efectivo recibido (Bs)'), { target: { value: '10' } })
    fireEvent.click(screen.getByRole('button', { name: 'Cobrar' }))

    expect(await screen.findByRole('alert')).toHaveTextContent(
      'No se pudo registrar la venta. Falta 1 unidad de Cerveza Paceña. Pide al Dueño que ingrese stock y vuelve a intentar.',
    )
  })

  it('no muestra costos al Vendedor y conserva catálogo y ticket a 390 y 1024 px', async () => {
    for (const width of [390, 1024]) {
      Object.defineProperty(window, 'innerWidth', { configurable: true, value: width })
      const { unmount, container } = renderScreen()
      expect(await screen.findByRole('heading', { name: 'Productos' })).toBeInTheDocument()
      expect(screen.getByRole('heading', { name: 'Ticket' })).toBeInTheDocument()
      expect(screen.queryByText(/costo|margen|ganancia/i)).not.toBeInTheDocument()
      const layout = container.querySelector('[data-testid="sales-layout"]')
      expect(layout?.className).toContain('md:grid-cols-[minmax(0,1fr)_22rem]')
      expect(screen.getByRole('tab', { name: 'Productos' })).toHaveClass('min-h-11')
      unmount()
    }
  })

  it('cobra en efectivo y muestra el vuelto (RF-POS-03, R-05)', async () => {
    const { registerSale } = renderScreen()
    await addProduct('Cerveza Paceña', 2)
    await addProduct('Vino Tinto')

    expect(screen.getByText('Bs 39,00')).toBeInTheDocument()
    fireEvent.change(screen.getByLabelText('Efectivo recibido (Bs)'), { target: { value: '50' } })
    expect(screen.getByText('Vuelto: Bs 11,00')).toBeInTheDocument()

    fireEvent.click(screen.getByRole('button', { name: 'Cobrar' }))

    expect(await screen.findByText('Venta de Bs 39,00 registrada.')).toBeInTheDocument()
    expect(registerSale).toHaveBeenCalledWith(
      expect.objectContaining({
        sellerId: 'seller-1',
        lines: [
          { productId: 'cerveza', quantity: 2 },
          { productId: 'vino', quantity: 1 },
        ],
        payment: { type: 'cash', receivedCents: 5000 },
      }),
      '2026-12-01',
    )
    expect(screen.getByText('Agrega productos para iniciar la venta.')).toBeInTheDocument()
  })

  it('avisa cuánto falta si el efectivo no alcanza (R-05)', async () => {
    renderScreen()
    await addProduct('Cerveza Paceña')

    fireEvent.change(screen.getByLabelText('Efectivo recibido (Bs)'), { target: { value: '5' } })
    expect(screen.getByText('Falta: Bs 2,00')).toBeInTheDocument()

    fireEvent.click(screen.getByRole('button', { name: 'Cobrar' }))

    expect(await screen.findByRole('alert')).toHaveTextContent(
      'Falta Bs 2,00 para completar el cobro.',
    )
  })

  it('bloquea el cobro si no hay una caja abierta', async () => {
    renderScreen({ openSession: null })
    await addProduct('Cerveza Paceña')

    expect(await screen.findByText(/No tienes una caja abierta/)).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Cobrar' })).toBeDisabled()
    expect(screen.getByRole('link', { name: 'Ir a caja' })).toHaveAttribute('href', '#/caja')
  })

  it('cobra por QR solo después de confirmar el comprobante (RF-POS-04)', async () => {
    const { registerSale } = renderScreen()
    await addProduct('Cerveza Paceña')

    fireEvent.click(screen.getByRole('button', { name: 'QR' }))
    expect(screen.getByRole('button', { name: 'Cobrar' })).toBeDisabled()

    fireEvent.click(screen.getByLabelText('Confirmo que recibí el comprobante QR'))
    fireEvent.click(screen.getByRole('button', { name: 'Cobrar' }))

    expect(await screen.findByText('Venta de Bs 7,00 registrada.')).toBeInTheDocument()
    expect(registerSale).toHaveBeenCalledWith(
      expect.objectContaining({ payment: { type: 'qr', receiptConfirmed: true } }),
      '2026-12-01',
    )
  })

  it('muestra un aviso si no hay servicios conectados', async () => {
    render(<SalesScreen />)

    expect(
      await screen.findByText(/No se pudieron cargar los datos del punto de venta/),
    ).toBeInTheDocument()
    await waitFor(() => expect(screen.getByRole('button', { name: 'Cobrar' })).toBeDisabled())
  })

  it('calcula la fecha al cobrar y rechaza el lote vencido al cruzar la medianoche de La Paz (R-02)', async () => {
    vi.useFakeTimers({ toFake: ['Date'] })
    vi.setSystemTime(new Date('2026-12-06T03:59:00.000Z')) // 23:59 del 5 de diciembre en La Paz

    const registerSale = registerSaleWithExpiry('2026-12-05')
    render(
      <SalesScreen
        inventoryService={{
          listProducts: async () => PRODUCTS,
          getProductImage: async () => null,
          getStock: async () => 20,
          listPresentations: async () => [],
          listCombos: async () => [],
          getComboAvailability: async (comboId) => ({ ok: true, value: { comboId, availableQuantity: 0 } }),
        }}
        salesService={{ registerSale }}
        cashService={{ getOpenSession: async () => OPEN_SESSION }}
        sellerId="seller-1"
      />,
    )

    await addProduct('Cerveza Paceña')
    fireEvent.change(screen.getByLabelText('Efectivo recibido (Bs)'), {
      target: { value: '10' },
    })
    fireEvent.click(screen.getByRole('button', { name: 'Cobrar' }))

    expect(await screen.findByText('Venta de Bs 7,00 registrada.')).toBeInTheDocument()
    expect(registerSale).toHaveBeenLastCalledWith(expect.anything(), '2026-12-05')

    await addProduct('Cerveza Paceña')
    fireEvent.change(screen.getByLabelText('Efectivo recibido (Bs)'), {
      target: { value: '10' },
    })

    vi.setSystemTime(new Date('2026-12-06T04:01:00.000Z')) // 00:01 del 6 de diciembre en La Paz
    fireEvent.click(screen.getByRole('button', { name: 'Cobrar' }))

    expect(await screen.findByRole('alert')).toHaveTextContent('Stock insuficiente.')
    expect(registerSale).toHaveBeenLastCalledWith(expect.anything(), '2026-12-06')
  })
})

function registerSaleWithExpiry(expiryDate: IsoDate): SalesService['registerSale'] {
  const fake = createSalesFake({ pricesByProductId: { cerveza: 700 } })

  return vi.fn(async (sale: NewSale, today: IsoDate): Promise<Result<Sale>> => {
    if (today > expiryDate) {
      return {
        ok: false,
        error: {
          code: 'INSUFFICIENT_STOCK',
          what: 'Stock insuficiente.',
          why: 'El lote disponible ya venció.',
          how: 'Revisa el inventario o pide un ajuste al dueño.',
        },
      }
    }

    return fake.registerSale(sale, today)
  })
}
