# Tasks: Compras y Proveedores

## Carril 7 — Compras (`T-023`, rama `feat/agent-7-purchases`, ruta exclusiva `src/features/purchases/**`)
- [ ] COM-01 Escribir pruebas de `PurchasesServiceImpl` (permiso `manage_purchases`, CRUD proveedores, compra al contado y a crédito con ingreso vía `InventoryService.receiveLot`, abonos parciales sin exceder saldo pendiente).
- [ ] COM-02 Implementar `PurchasesServiceImpl` sobre `Storage`, `AuthService` e `InventoryService`, más `src/features/purchases/fake.ts`.
- [ ] COM-03 Implementar `PurchasesScreen.tsx` con pestañas (Proveedores, Registrar compra/ingreso, Cuentas por pagar y abonos con alertas de vencimiento) + pruebas UI. Exportar en `src/features/purchases/index.ts`.
