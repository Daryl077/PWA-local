# Implementation Plan: Inventory Module

**Branch**: `feat/agent-1-inventory` (`T-017`) | **Updated**: 2026-11-30 | **Spec**: [spec.md](./spec.md)

## Summary
Módulo de inventario en `src/features/inventory/` sobre los contratos globales de `src/contracts/entities.ts`, `src/contracts/services.ts` y `src/contracts/storage.ts`, con persistencia en `StorageImpl` (Dexie v2) y pruebas co-ubicadas `*.test.ts(x)` en Vitest + Testing Library.

## Structure (actual)
```text
src/
├── contracts/
│   ├── common.ts
│   ├── entities.ts          # Category, Product, Lot, StockMovement, WasteReason
│   ├── services.ts          # InventoryService (incluye listLots, listMovements), Action ('register_waste', etc.)
│   └── storage.ts           # Storage, Repositories
├── features/inventory/
│   ├── index.ts             # Puerta pública del módulo
│   ├── fake.ts              # createInventoryFake() en memoria
│   ├── domain/              # Reglas puras y servicios + *.test.ts co-ubicados
│   └── ui/                  # Category*, Lot*, Product*, ExpirationAlerts, InventoryScreen + *.test.tsx co-ubicados
└── storage/
    └── storage.ts           # StorageImpl (Dexie v2)
```

## Pending in T-017
1. Unificar `InventoryServiceImpl` (catálogo + lotes + `listLots` + `listMovements`) y exportarlo en `src/features/inventory/index.ts`.
2. Implementar `ProductList.tsx`, `ProductForm.tsx`, `ProductScreen.tsx` + pruebas (RF-INV-01, ocultando `costCents` al Vendedor).
3. Implementar `ExpirationAlerts.tsx` + pruebas (RF-INV-04, solo Dueño).
4. Implementar `InventoryScreen.tsx` con pestañas filtradas por permisos (`view_stock`, `manage_products`, `manage_categories`, `view_costs`) y conectar `LotScreen` a `listProducts()` + `listLots()`.
