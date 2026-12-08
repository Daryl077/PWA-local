# Data Model: Inventory Module

Fuente autoritativa: `src/contracts/entities.ts` y `docs/CONTRATOS.md`.

## Entities

### Category
- `id: Id` (UUID)
- `name: string`
- `expiryAlertDays: number` (entero positivo; valores por defecto sugeridos: Cervezas 30, Vinos/Licores 60, Otros 30)

### Product
- `id: Id` (UUID)
- `name: string`
- `categoryId: Id`
- `priceCents: Cents` (entero >= 0)
- `costCents: Cents` (entero >= 0; oculto al Vendedor en UI)
- `minStock: number` (entero >= 0)
- `isFavorite: boolean`
- `active: boolean`

*(Nota: `Product` no tiene campo `description`.)*

### Lot
- `id: Id` (UUID)
- `productId: Id`
- `expiryDate: IsoDate` (`YYYY-MM-DD`)
- `unitCostCents: Cents` (entero >= 0)
- `receivedAt: IsoDateTime` (ISO 8601 UTC)

### StockMovement (append-only)
- Base: `{ id: Id, productId: Id, lotId: Id, occurredAt: IsoDateTime, userId: Id }`
- Variantes discriminadas:
  - `{ type: 'receipt', quantity: number }`
  - `{ type: 'sale', quantity: number, saleId: Id }`
  - `{ type: 'waste', quantity: number, reason: 'expired' | 'broken' | 'other', lossCents: Cents }`
  - `{ type: 'adjustment', delta: number, reason: string }`
