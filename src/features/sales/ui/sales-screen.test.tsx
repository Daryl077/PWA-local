import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'

import type { IsoDate, Result } from '../../../contracts/common'
import type { CashSession, Product, Sale } from '../../../contracts/entities'
import type { NewSale, SalesService } from '../../../contracts/services'
import { createCustomersFake, createSalesFake } from '../fake'
import { CustomersScreen } from './customers-screen'
import { SalesScreen } from './sales-screen'

afterEach(() => {
  vi.useRealTimers()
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

function renderScreen(options: { openSession?: CashSession | null } = {}) {
  const sales = createSalesFake({
    pricesByProductId: { cerveza: 700, vino: 2500 },
    now: () => '2026-12-01T15:00:00.000Z',
  })
  const registerSale = vi.spyOn(sales, 'registerSale')

  render(
    <SalesScreen
      inventoryService={{ listProducts: async () => PRODUCTS }}
      salesService={sales}
      cashService={{
        getOpenSession: async () =>
          options.openSession === undefined ? OPEN_SESSION : options.openSession,
      }}
      sellerId="seller-1"
      today="2026-12-01"
    />,
  )

  return { registerSale }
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
    expect(screen.getByLabelText('Buscar producto')).toBeInTheDocument()
    expect(screen.getByText('Cerveza Paceña')).toBeInTheDocument()
    expect(screen.getByText('Vino Tinto')).toBeInTheDocument()
    expect(screen.queryByText('Producto descontinuado')).not.toBeInTheDocument()
    expect(screen.queryByText('Tarjeta')).not.toBeInTheDocument()
  })

  it('filtra los productos con el buscador', async () => {
    renderScreen()
    await screen.findByText('Cerveza Paceña')

    fireEvent.change(screen.getByLabelText('Buscar producto'), { target: { value: 'vino' } })

    expect(screen.queryByText('Cerveza Paceña')).not.toBeInTheDocument()
    expect(screen.getByText('Vino Tinto')).toBeInTheDocument()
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

  it('permite vender a crédito y muestra el disponible del cliente (RF-RPT-03)', async () => {
    const customer = {
      id: 'customer-1', name: 'Cliente frecuente', phone: '',
      creditLimitCents: 5000, creditDays: 15, active: true,
    }
    const sales = createSalesFake({ pricesByProductId: { cerveza: 700 }, initialCustomers: [customer] })
    const registerSale = vi.spyOn(sales, 'registerSale')
    const customers = createCustomersFake({
      initialCustomers: [customer],
      initialSales: [{
        id: 'old-sale', cashSessionId: 'session-1', sellerId: 'seller-1', lines: [], totalCents: 3000,
        payment: { type: 'credit', customerId: 'customer-1', dueDate: '2026-12-15' },
        createdAt: '2026-12-01T12:00:00.000Z',
      }],
    })
    const { unmount } = render(
      <SalesScreen
        inventoryService={{ listProducts: async () => PRODUCTS }}
        salesService={sales}
        cashService={{ getOpenSession: async () => OPEN_SESSION }}
        customersService={customers}
        sellerId="seller-1"
        today="2026-12-07"
      />,
    )
    await addProduct('Cerveza Paceña')

    fireEvent.click(screen.getByRole('button', { name: 'Crédito' }))

    expect(screen.getByLabelText('Cliente para crédito')).toBeInTheDocument()
    fireEvent.change(screen.getByLabelText('Cliente para crédito'), { target: { value: 'customer-1' } })
    expect(screen.getByText('Disponible: Bs 20,00')).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: 'Cobrar' }))

    expect(await screen.findByText('Venta de Bs 7,00 registrada.')).toBeInTheDocument()
    expect(registerSale).toHaveBeenCalledWith(
      expect.objectContaining({ payment: { type: 'credit', customerId: 'customer-1' } }),
      '2026-12-07',
    )

    const [creditSale] = await sales.listSales()
    expect(creditSale?.payment).toMatchObject({ type: 'credit', customerId: 'customer-1' })
    if (!creditSale) throw new Error('La venta a crédito debería quedar registrada.')
    unmount()
    const paymentCustomers = createCustomersFake({
      initialCustomers: [customer],
      initialSales: [creditSale],
      now: () => '2026-12-07T13:00:00.000Z',
    })
    render(<CustomersScreen auth={{ can: () => true }} customers={paymentCustomers} />)
    await screen.findByRole('heading', { name: 'Cliente frecuente' })
    fireEvent.change(screen.getByLabelText('Cliente para el abono'), { target: { value: 'customer-1' } })
    fireEvent.change(screen.getByLabelText('Monto del abono (Bs)'), { target: { value: '7' } })
    fireEvent.click(screen.getByLabelText('QR'))
    fireEvent.click(screen.getByLabelText('Confirmo que recibí el comprobante QR'))
    fireEvent.click(screen.getByRole('button', { name: 'Registrar abono' }))

    expect(await screen.findByRole('status')).toHaveTextContent('Abono de Bs 7,00 registrado.')
    expect(await screen.findByText('Saldo pendiente: Bs 0,00')).toBeInTheDocument()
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
        inventoryService={{ listProducts: async () => PRODUCTS }}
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
