import { useState } from 'react'
import { fireEvent, render, screen } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import type { ProductPresentation, Supplier } from '../../../contracts/entities'
import type { ProductView } from '../../../contracts/services'
import {
  PurchaseModal,
  type NewPurchaseLineState,
  type PurchaseFormState,
} from './PurchaseModal'

const SUPPLIER: Supplier = {
  id: 'supplier-1',
  name: 'Distribuidora',
  phone: '70000000',
  orderChannel: 'WhatsApp',
  notes: '',
  active: true,
}

const PRODUCTS: ProductView[] = [
  {
    id: 'product-1',
    name: 'Paceña 620ml',
    categoryId: 'category-1',
    priceCents: 1500,
    costCents: null,
    minStock: 0,
    isFavorite: false,
    active: true,
  },
  {
    id: 'product-2',
    name: 'Agua 2L',
    categoryId: 'category-1',
    priceCents: 800,
    costCents: null,
    minStock: 0,
    isFavorite: false,
    active: true,
  },
]

const PRESENTATIONS: ProductPresentation[] = [
  {
    id: 'presentation-1',
    productId: 'product-1',
    name: 'Caja x12',
    unitsPerPresentation: 12,
    priceCents: 14400,
    active: true,
  },
]

function createInitialForm(): PurchaseFormState {
  return {
    id: 'purchase-1',
    supplierId: SUPPLIER.id,
    paymentTerm: 'cash',
    dueDate: '',
    initialPaidBs: '0',
    notes: '',
    lines: [
      {
        productId: 'product-1',
        presentationId: '',
        quantity: 1,
        unitCostBs: '10',
        packageQuantity: 1,
        packagePriceBs: '',
        expiryDate: '2027-01-10',
        acceptExpired: false,
      },
    ],
  }
}

function ModalHarness() {
  const [form, setForm] = useState<PurchaseFormState>(createInitialForm)

  function updateLine(index: number, updates: Partial<NewPurchaseLineState>) {
    setForm((current) => ({
      ...current,
      lines: current.lines.map((line, position) =>
        position === index ? { ...line, ...updates } : line,
      ),
    }))
  }

  return (
    <PurchaseModal
      suppliers={[SUPPLIER]}
      products={PRODUCTS}
      presentations={PRESENTATIONS}
      form={form}
      formError={null}
      isSaving={false}
      totalCents={0}
      onChange={setForm}
      onAddLine={() => {}}
      onRemoveLine={() => {}}
      onUpdateLine={updateLine}
      onClose={() => {}}
      onSubmit={(event) => event.preventDefault()}
    />
  )
}

describe('PurchaseModal: limpiado de campos al cambiar de modo (RF-COM-08)', () => {
  it('al volver de paquete a Unidad deja vacíos el costo y el precio por paquete', () => {
    render(<ModalHarness />)

    fireEvent.change(screen.getByTestId('select-line-presentation-0'), {
      target: { value: 'presentation-1' },
    })
    fireEvent.change(screen.getByTestId('input-line-packages-0'), { target: { value: '5' } })
    fireEvent.change(screen.getByTestId('input-line-package-price-0'), { target: { value: '100' } })
    expect(screen.getByTestId('line-package-summary-0')).toHaveTextContent(
      'Ingresan 60 unidades',
    )

    fireEvent.change(screen.getByTestId('select-line-presentation-0'), { target: { value: '' } })
    expect(screen.getByTestId('input-line-qty-0')).toHaveValue(1)
    expect(screen.getByTestId('input-line-cost-0')).toHaveValue('')

    fireEvent.change(screen.getByTestId('select-line-presentation-0'), {
      target: { value: 'presentation-1' },
    })
    expect(screen.getByTestId('input-line-packages-0')).toHaveValue(1)
    expect(screen.getByTestId('input-line-package-price-0')).toHaveValue('')
  })

  it('al cambiar de producto deja vacíos el costo, el paquete y la presentación', () => {
    render(<ModalHarness />)

    fireEvent.change(screen.getByTestId('select-line-presentation-0'), {
      target: { value: 'presentation-1' },
    })
    fireEvent.change(screen.getByTestId('input-line-packages-0'), { target: { value: '5' } })
    fireEvent.change(screen.getByTestId('input-line-package-price-0'), { target: { value: '100' } })

    fireEvent.change(screen.getByTestId('select-line-product-0'), {
      target: { value: 'product-2' },
    })
    expect(screen.getByTestId('select-line-presentation-0')).toHaveValue('')
    expect(screen.getByTestId('input-line-qty-0')).toHaveValue(1)
    expect(screen.getByTestId('input-line-cost-0')).toHaveValue('')

    fireEvent.change(screen.getByTestId('select-line-product-0'), {
      target: { value: 'product-1' },
    })
    fireEvent.change(screen.getByTestId('select-line-presentation-0'), {
      target: { value: 'presentation-1' },
    })
    expect(screen.getByTestId('input-line-packages-0')).toHaveValue(1)
    expect(screen.getByTestId('input-line-package-price-0')).toHaveValue('')
  })
})
