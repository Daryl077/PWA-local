import { describe, expect, it } from 'vitest'

import type { Action, AuthService } from '../../../contracts/services'
import type { NewCustomerPayment } from '../../../contracts/services'
import type { Customer, CustomerPayment, Role, Sale, UserInfo } from '../../../contracts/entities'
import { MemoryStorage } from '../testing/memory-storage'
import { CustomersServiceImpl } from './customers-service'

const NOW = '2026-12-07T10:00:00.000Z'

function createAuth(role: Role, actions: Action[]): AuthService {
  const user: UserInfo = {
    id: role === 'owner' ? 'owner-1' : 'seller-1',
    name: role === 'owner' ? 'Dueño' : 'Vendedor',
    role,
    active: true,
  }
  return {
    currentUser: () => user,
    login: async () => ({ ok: true, value: user }),
    logout: () => {},
    lock: () => {},
    can: (action) => actions.includes(action),
    createSeller: async () => ({ ok: true, value: user }),
    setSellerActive: async () => ({ ok: true, value: user }),
    resetSellerPassword: async () => ({ ok: true, value: undefined }),
    changeOwnPassword: async () => ({ ok: true, value: undefined }),
    listSellers: async () => [],
  }
}

const OWNER = createAuth('owner', ['manage_purchases', 'view_stock'])
const SELLER = createAuth('seller', ['view_stock'])
const SELLING_SELLER = createAuth('seller', ['view_stock', 'sell'])

describe('CustomersServiceImpl: permisos y consulta', () => {
  it('el Vendedor solo recibe nombre y crédito disponible de clientes activos', async () => {
    const storage = new MemoryStorage()
    const customer: Customer = {
      id: 'customer-1', name: 'Cliente activo', phone: '70000000',
      creditLimitCents: 10000, creditDays: 15, active: true,
    }
    const inactive: Customer = { ...customer, id: 'customer-off', name: 'Cliente inactivo', active: false }
    await storage.repositories.customers.put(customer)
    await storage.repositories.customers.put(inactive)
    const creditSale: Sale = {
      id: 'sale-credit-1', cashSessionId: 'session-1', sellerId: 'seller-1', lines: [], totalCents: 6000,
      payment: { type: 'credit', customerId: customer.id, dueDate: '2026-12-22' },
      createdAt: '2026-12-07T10:00:00.000Z',
    }
    await storage.repositories.sales.add(creditSale)
    const payment: CustomerPayment = {
      id: 'customer-payment-1', customerId: customer.id, amountCents: 1500,
      method: 'cash', paidAt: '2026-12-07T11:00:00.000Z', userId: 'seller-1',
    }
    await storage.repositories.customerPayments.add(payment)
    const service = new CustomersServiceImpl(storage, SELLER)

    const options = await service.listCustomerOptions()
    const fullList = await service.listCustomers()

    expect(options).toEqual([{ id: customer.id, name: customer.name, availableCreditCents: 5500 }])
    expect(fullList).toEqual([])
  })

  it('el Dueño ve las fichas completas', async () => {
    const storage = new MemoryStorage()
    const customer: Customer = {
      id: 'customer-1', name: 'Cliente', phone: '70000000',
      creditLimitCents: 10000, creditDays: 15, active: true,
    }
    await storage.repositories.customers.put(customer)
    const service = new CustomersServiceImpl(storage, OWNER)

    await expect(service.listCustomers()).resolves.toEqual([customer])
  })
})

describe('CustomersServiceImpl: administración (RF-RPT-03)', () => {
  it('el Dueño crea clientes con plazo predeterminado de 15 días', async () => {
    const storage = new MemoryStorage()
    const service = new CustomersServiceImpl(storage, OWNER, { newId: () => 'customer-new' })

    const result = await service.createCustomer({
      name: '  Cliente nuevo  ', phone: '70000000', creditLimitCents: 25000,
    })

    expect(result).toEqual({
      ok: true,
      value: {
        id: 'customer-new', name: 'Cliente nuevo', phone: '70000000',
        creditLimitCents: 25000, creditDays: 15, active: true,
      },
    })
  })

  it('el Dueño edita datos y estado sin cambiar campos que no envió', async () => {
    const storage = new MemoryStorage()
    const customer: Customer = {
      id: 'customer-1', name: 'Cliente', phone: '70000000',
      creditLimitCents: 25000, creditDays: 15, active: true,
    }
    await storage.repositories.customers.put(customer)
    const service = new CustomersServiceImpl(storage, OWNER)

    const result = await service.updateCustomer({ id: customer.id, name: '  Cliente nuevo ', active: false })

    expect(result).toEqual({
      ok: true,
      value: { ...customer, name: 'Cliente nuevo', active: false },
    })
  })

  it('el Vendedor no puede crear ni editar clientes', async () => {
    const storage = new MemoryStorage()
    const service = new CustomersServiceImpl(storage, SELLER)

    const created = await service.createCustomer({ name: 'Cliente', phone: '', creditLimitCents: 0 })
    const updated = await service.updateCustomer({ id: 'customer-1', active: false })

    expect(created.ok).toBe(false)
    expect(updated.ok).toBe(false)
    await expect(storage.repositories.customers.list()).resolves.toEqual([])
  })
})

describe('CustomersServiceImpl: abonos (RF-RPT-03)', () => {
  it('el Vendedor registra un abono en efectivo dentro del saldo y deja trazabilidad', async () => {
    const storage = new MemoryStorage()
    const customer: Customer = {
      id: 'customer-1', name: 'Cliente', phone: '', creditLimitCents: 10000, creditDays: 15, active: true,
    }
    await storage.repositories.customers.put(customer)
    await storage.repositories.sales.add({
      id: 'sale-credit-1', cashSessionId: 'session-1', sellerId: 'seller-1', lines: [], totalCents: 6000,
      payment: { type: 'credit', customerId: customer.id, dueDate: '2026-12-07' }, createdAt: NOW,
    })
    await storage.repositories.cashSessions.put({
      id: 'session-1', sellerId: 'seller-1', openedAt: NOW, openingFloatCents: 0,
    })
    const service = new CustomersServiceImpl(storage, SELLING_SELLER, {
      newId: () => 'payment-1', now: () => NOW,
    })

    const result = await service.registerPayment({ customerId: customer.id, amountCents: 1500, method: 'cash' })

    expect(result).toEqual({
      ok: true,
      value: {
        id: 'payment-1', customerId: customer.id, amountCents: 1500,
        method: 'cash', paidAt: NOW, userId: 'seller-1',
      },
    })
    await expect(storage.repositories.customerPayments.list()).resolves.toHaveLength(1)
  })

  it('rechaza el abono que supera el saldo sin guardar ningún pago', async () => {
    const storage = new MemoryStorage()
    await storage.repositories.customers.put({
      id: 'customer-1', name: 'Cliente', phone: '', creditLimitCents: 10000, creditDays: 15, active: true,
    })
    await storage.repositories.sales.add({
      id: 'sale-credit-1', cashSessionId: 'session-1', sellerId: 'seller-1', lines: [], totalCents: 6000,
      payment: { type: 'credit', customerId: 'customer-1', dueDate: '2026-12-07' }, createdAt: NOW,
    })
    await storage.repositories.cashSessions.put({
      id: 'session-1', sellerId: 'seller-1', openedAt: NOW, openingFloatCents: 0,
    })
    const service = new CustomersServiceImpl(storage, SELLING_SELLER)

    const result = await service.registerPayment({ customerId: 'customer-1', amountCents: 6001, method: 'cash' })

    expect(result.ok).toBe(false)
    if (!result.ok) expect(result.error.code).toBe('PAYMENT_EXCEEDS_BALANCE')
    await expect(storage.repositories.customerPayments.list()).resolves.toEqual([])
  })

  it('requiere caja abierta para efectivo, pero permite QR confirmado', async () => {
    const storage = new MemoryStorage()
    await storage.repositories.customers.put({
      id: 'customer-1', name: 'Cliente', phone: '', creditLimitCents: 10000, creditDays: 15, active: true,
    })
    await storage.repositories.sales.add({
      id: 'sale-credit-1', cashSessionId: 'session-1', sellerId: 'seller-1', lines: [], totalCents: 2000,
      payment: { type: 'credit', customerId: 'customer-1', dueDate: '2026-12-07' }, createdAt: NOW,
    })
    const service = new CustomersServiceImpl(storage, SELLING_SELLER)

    const cash = await service.registerPayment({ customerId: 'customer-1', amountCents: 500, method: 'cash' })
    const qr = await service.registerPayment({
      customerId: 'customer-1', amountCents: 500, method: 'qr', receiptConfirmed: true,
    })

    expect(cash.ok).toBe(false)
    if (!cash.ok) expect(cash.error.code).toBe('NO_OPEN_CASH_SESSION')
    expect(qr.ok).toBe(true)
  })

  it('rechaza un abono QR sin confirmación manual', async () => {
    const storage = new MemoryStorage()
    const service = new CustomersServiceImpl(storage, SELLING_SELLER)
    const unconfirmed = {
      customerId: 'customer-1', amountCents: 500, method: 'qr', receiptConfirmed: false,
    } as unknown as NewCustomerPayment

    const result = await service.registerPayment(unconfirmed)

    expect(result.ok).toBe(false)
    if (!result.ok) expect(result.error.code).toBe('INVALID_CUSTOMER_PAYMENT')
  })
})
