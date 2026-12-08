# Data Model: Administración, Respaldo y Reportes

Fuente autoritativa: `src/contracts/entities.ts` y `src/contracts/services.ts`.

## Respaldo JSON (`BackupPayload`)
- `version: 2`
- `exportedAt: IsoDateTime`
- `tables`: `categories`, `products`, `lots`, `stockMovements`, `sales`, `cashSessions`, `cashExpenses`, `settings`, `suppliers`, `purchases`, `supplierPayments`, y `usersInfo` (solo `UserInfo`, **nunca `passwordHash`**).

## Reportes (`ReportsService`)
- `DailyShiftReport`: `{ sessionId, sellerId, sellerName, openedAt, closedAt?, openingFloatCents, cashSalesCents, qrSalesCents, totalSalesCents, expensesCents, expectedCashCents, countedCents?, differenceCents? }`
- `ProductProfitReport`: `{ productId, productName, unitsSold, revenueCents, costCents, profitCents, marginPercent }`
- `WasteAndExpiryReport`: `{ wastes: WasteReportEntry[], totalWasteLossCents, expiringLots: ExpiringLot[] }`
