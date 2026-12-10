import { describe, expect, expectTypeOf, it } from 'vitest'

import type {
  ExpiringLot as ContractExpiringLot,
  InventoryService as ContractInventoryService,
  LotAllocation as ContractLotAllocation,
} from '../../contracts/services'
import * as publicApi from './index'
import type { ExpiringLot, InventoryService, LotAllocation } from './index'
import publicApiSource from './index.ts?raw'

describe('API pública del módulo de inventario (INV-003)', () => {
  it('expone los servicios, pantallas y tipos esenciales del inventario', () => {
    expect(Object.keys(publicApi).sort()).toEqual([
      'CategoryScreen',
      'ComboScreen',
      'ExpirationAlerts',
      'InventoryScreen',
      'InventoryServiceImpl',
      'LotInventoryServiceImpl',
      'LotScreen',
      'ProductForm',
      'ProductList',
      'ProductScreen',
      'createInventoryFake',
      'receiveLotIntoTx',
    ])
    expect(publicApi).not.toHaveProperty('default')
  })

  it('publica los tipos del contrato sin crear copias distintas', () => {
    expectTypeOf<InventoryService>().toEqualTypeOf<ContractInventoryService>()
    expectTypeOf<ExpiringLot>().toEqualTypeOf<ContractExpiringLot>()
    expectTypeOf<LotAllocation>().toEqualTypeOf<ContractLotAllocation>()
  })

  it('entrega un fake que implementa InventoryService', async () => {
    const inventory: InventoryService = publicApi.createInventoryFake()

    await expect(inventory.getStock('producto-1', '2026-11-08')).resolves.toBe(0)
    await expect(inventory.listCategories()).resolves.toEqual([])
  })

  it('no filtra archivos internos ni usa exportaciones comodín', () => {
    // Solo se permite la puerta interna del fake y los contratos compartidos.
    const exportSources = Array.from(
      publicApiSource.matchAll(/from\s+['"]([^'"]+)['"]/g),
      (match) => match[1],
    ).sort()

    expect(exportSources).toEqual([
      '../../contracts/services',
      './domain/inventory-service',
      './domain/inventory-service',
      './fake',
      './ui/CategoryScreen',
      './ui/ComboScreen',
      './ui/ExpirationAlerts',
      './ui/InventoryScreen',
      './ui/LotScreen',
      './ui/ProductForm',
      './ui/ProductList',
      './ui/ProductScreen',
    ])
    expect(publicApiSource).not.toMatch(/export\s+\*/)
    expect(publicApiSource).not.toMatch(/featureNotReady/)
  })
})
