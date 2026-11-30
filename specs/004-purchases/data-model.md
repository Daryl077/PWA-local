# Data Model: Compras y Proveedores

Fuente autoritativa: `src/contracts/entities.ts`, `src/contracts/services.ts` y `src/storage/storage.ts` (Dexie v2).

- `Supplier`: `{ id, name, phone, orderChannel, notes, active }`
- `PurchasePaymentTerm`: `'cash' | 'credit'`
- `PurchaseLine`: `{ productId, lotId, quantity, unitCostCents, expiryDate }`
- `Purchase`: `{ id, supplierId, paymentTerm, dueDate?, lines, totalCents, paidCents, notes, userId, createdAt }`
- `SupplierPayment`: `{ id, purchaseId, supplierId, amountCents, note, userId, paidAt }` (append-only)
