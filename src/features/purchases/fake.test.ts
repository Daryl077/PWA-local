import { describe, expect, it } from 'vitest'
import { createPurchasesFake } from './fake'

describe('createPurchasesFake', () => {
  it('implementa PurchasesService completamente en memoria', async () => {
    const fake = createPurchasesFake()

    // 1. Proveedores
    const supRes = await fake.createSupplier({
      name: 'Proveedor Fake',
      phone: '71122334',
      orderChannel: 'WhatsApp',
      notes: 'Notas de prueba',
    })
    expect(supRes.ok).toBe(true)
    if (!supRes.ok) return

    const suppliers = await fake.listSuppliers()
    expect(suppliers).toHaveLength(1)
    expect(suppliers[0]?.name).toBe('Proveedor Fake')

    // 2. Compras
    const purchases = await fake.listPurchases()
    expect(purchases).toHaveLength(0)

    // 3. Pagos
    const payments = await fake.listSupplierPayments()
    expect(payments).toHaveLength(0)
  })
})
