# Data Model: Caja y Ventas (POS)

Fuente autoritativa: `src/contracts/entities.ts` y `src/contracts/services.ts`.

## Entidades de Caja
- `CashSession`: `{ id, sellerId, openedAt, openingFloatCents, closedAt?, closing? }`
- `CashClosing`: `{ countedCents, expectedCents, differenceCents, explanation }`
- `CashExpense`: `{ id, cashSessionId, amountCents, description, createdAt }` (append-only)
- `CashSessionSummary`: `{ session, cashSalesCents, qrSalesCents, totalSalesCents, expensesCents, expectedCashCents }`
  - `expectedCashCents = session.openingFloatCents + cashSalesCents - expensesCents`

## Entidades de Ventas
- `Payment`: `{ type: 'cash', receivedCents, changeCents } | { type: 'qr', receiptConfirmed: true }`
- `SaleLine`: `{ productId, lotId, quantity, unitPriceCents, unitCostCents }`
- `Sale`: `{ id, cashSessionId, sellerId, lines, totalCents, payment, createdAt }` (append-only, idempotente por `id`)
