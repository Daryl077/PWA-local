const immutableTables = [
  'stock_movements',
  'sales',
  'sale_lines',
  'sale_line_components',
  'sale_line_movements',
  'cash_expenses',
  'supplier_payments',
] as const

export const immutableTriggerNames = immutableTables.flatMap((table) => [
  `${table}_no_update`,
  `${table}_no_delete`,
])

export const immutableTriggerSql = immutableTables.flatMap((table) => {
  const message = `No se puede modificar ni borrar ${table.replaceAll('_', ' ')}. Registra un movimiento nuevo para corregirlo.`
  return [
    `CREATE TRIGGER IF NOT EXISTS ${table}_no_update BEFORE UPDATE ON ${table} BEGIN SELECT RAISE(ABORT, '${message}'); END;`,
    `CREATE TRIGGER IF NOT EXISTS ${table}_no_delete BEFORE DELETE ON ${table} BEGIN SELECT RAISE(ABORT, '${message}'); END;`,
  ]
}).join('\n')
