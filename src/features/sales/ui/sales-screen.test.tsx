import { fireEvent, render, screen } from '@testing-library/react'
import { describe, expect, it } from 'vitest'

import { SalesScreen } from './sales-screen'

describe('SalesScreen', () => {
  it('agrega productos, calcula el total y confirma el cobro elegido', () => {
    render(<SalesScreen />)

    fireEvent.click(screen.getByRole('button', { name: 'Agregar Cerveza Paceña' }))
    fireEvent.click(screen.getByRole('button', { name: 'Agregar Cerveza Paceña' }))
    fireEvent.click(screen.getByRole('button', { name: 'QR', pressed: false }))

    expect(screen.getAllByText('Bs 24,00')).toHaveLength(2)
    fireEvent.click(screen.getByRole('button', { name: 'Cobrar' }))

    expect(screen.getByRole('status')).toHaveTextContent('Venta de Bs 24,00 confirmada por QR')
  })
})
