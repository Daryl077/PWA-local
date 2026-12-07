import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import { describe, expect, it } from 'vitest'

import type { UserInfo } from '../../../contracts/entities'
import type { Action, AuthService } from '../../../contracts/services'
import { createCustomersFake } from '../fake'
import { CustomersScreen } from './customers-screen'

const OWNER: UserInfo = { id: 'owner-1', name: 'Ana', role: 'owner', active: true }
const SELLER: UserInfo = { id: 'seller-1', name: 'Beto', role: 'seller', active: true }

function authFor(user: UserInfo): Pick<AuthService, 'can' | 'currentUser'> {
  return {
    currentUser: () => user,
    can: (action: Action) => {
      if (action === 'manage_purchases') return user.role === 'owner'
      return action === 'sell' || action === 'view_stock'
    },
  }
}

describe('CustomersScreen (RF-RPT-03)', () => {
  it('permite al Dueño crear y editar clientes con plazo y estado', async () => {
    const customers = createCustomersFake({
      initialCustomers: [{
        id: 'customer-1', name: 'Cliente actual', phone: '70000000',
        creditLimitCents: 10000, creditDays: 15, active: true,
      }],
      can: authFor(OWNER).can,
      newId: () => 'customer-new',
    })
    render(<CustomersScreen auth={authFor(OWNER)} customers={customers} />)

    expect(await screen.findByRole('heading', { name: 'Cliente actual' })).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: 'Editar Cliente actual' }))
    fireEvent.change(screen.getByLabelText('Nombre'), { target: { value: 'Cliente actualizado' } })
    fireEvent.click(screen.getByRole('button', { name: 'Guardar cambios' }))

    expect(await screen.findByRole('heading', { name: 'Cliente actualizado' })).toBeInTheDocument()
    fireEvent.change(screen.getByLabelText('Nombre'), { target: { value: 'Nuevo cliente' } })
    fireEvent.change(screen.getByLabelText('Teléfono'), { target: { value: '71112222' } })
    fireEvent.change(screen.getByLabelText('Límite de crédito (Bs)'), { target: { value: '250' } })
    fireEvent.change(screen.getByLabelText('Plazo de crédito (días)'), { target: { value: '20' } })
    fireEvent.click(screen.getByRole('button', { name: 'Crear cliente' }))

    expect(await screen.findByRole('heading', { name: 'Nuevo cliente' })).toBeInTheDocument()
    await expect(customers.listCustomers()).resolves.toEqual(expect.arrayContaining([
      expect.objectContaining({ name: 'Nuevo cliente', creditLimitCents: 25000, creditDays: 20 }),
    ]))
    fireEvent.click(screen.getByRole('button', { name: 'Desactivar Cliente actualizado' }))
    expect(await screen.findByRole('button', { name: 'Activar Cliente actualizado' })).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: 'Activar Cliente actualizado' }))
    expect(await screen.findByRole('button', { name: 'Desactivar Cliente actualizado' })).toBeInTheDocument()
  })

  it('registra un abono QR confirmado y bloquea al Vendedor', async () => {
    const customer = {
      id: 'customer-1', name: 'Cliente', phone: '',
      creditLimitCents: 5000, creditDays: 15, active: true,
    }
    const customers = createCustomersFake({
      initialCustomers: [customer],
      initialSales: [{
        id: 'sale-1', cashSessionId: 'session-1', sellerId: 'seller-1', lines: [], totalCents: 3000,
        payment: { type: 'credit', customerId: customer.id, dueDate: '2026-12-22' },
        createdAt: '2026-12-07T10:00:00.000Z',
      }],
      can: authFor(OWNER).can,
      newId: () => 'payment-1',
      now: () => '2026-12-07T11:00:00.000Z',
    })
    const { unmount } = render(<CustomersScreen auth={authFor(OWNER)} customers={customers} />)

    await screen.findByRole('heading', { name: 'Cliente' })
    fireEvent.change(screen.getByLabelText('Cliente para el abono'), { target: { value: 'customer-1' } })
    fireEvent.change(screen.getByLabelText('Monto del abono (Bs)'), { target: { value: '30' } })
    fireEvent.click(screen.getByLabelText('QR'))
    fireEvent.click(screen.getByLabelText('Confirmo que recibí el comprobante QR'))
    fireEvent.click(screen.getByRole('button', { name: 'Registrar abono' }))

    expect(await screen.findByRole('status')).toHaveTextContent('Abono de Bs 30,00 registrado.')
    expect(await screen.findByText('Saldo pendiente: Bs 0,00')).toBeInTheDocument()
    await waitFor(async () => {
      await expect(customers.listCustomerOptions()).resolves.toEqual([
        { id: 'customer-1', name: 'Cliente', availableCreditCents: 5000 },
      ])
    })

    unmount()
    render(<CustomersScreen auth={authFor(SELLER)} customers={customers} />)
    expect(screen.getByRole('alert')).toHaveTextContent('Solo el Dueño')
    expect(screen.queryByRole('button', { name: 'Crear cliente' })).not.toBeInTheDocument()
  })
})
