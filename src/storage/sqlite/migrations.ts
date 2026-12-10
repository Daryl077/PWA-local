import schemaV1 from './schema-v1.sql?raw'
import type { SqlDriver, SqlExecutor } from './driver'
import { immutableTriggerSql } from './immutable-triggers'

export type Migration = { version: number; sql: string }

export const migrations: readonly Migration[] = [
  { version: 1, sql: schemaV1 },
  { version: 2, sql: immutableTriggerSql },
  {
    version: 3,
    sql: `ALTER TABLE sale_line_components
      ADD COLUMN normal_unit_price_cents INTEGER
      CHECK (normal_unit_price_cents IS NULL OR (typeof(normal_unit_price_cents) = 'integer' AND normal_unit_price_cents >= 0));`,
  },
]

export async function applyMigrations(
  driver: SqlDriver,
  orderedMigrations: readonly Migration[] = migrations,
): Promise<number[]> {
  let previousVersion = 0
  for (const migration of orderedMigrations) {
    if (migration.version <= previousVersion) throw new Error('Las migraciones deben estar ordenadas por versión ascendente.')
    previousVersion = migration.version
  }

  const applied: number[] = []
  await driver.transaction(async (transaction: SqlExecutor) => {
    const [current] = await transaction.query<{ user_version: number }>('PRAGMA user_version')
    let userVersion = Number(current?.user_version ?? 0)

    for (const migration of orderedMigrations) {
      if (migration.version <= userVersion) continue
      await transaction.execute(migration.sql)
      await transaction.execute(`PRAGMA user_version = ${migration.version}`)
      userVersion = migration.version
      applied.push(migration.version)
    }
  })
  return applied
}

export async function readUserVersion(driver: SqlExecutor): Promise<number> {
  const [row] = await driver.query<{ user_version: number }>('PRAGMA user_version')
  return Number(row?.user_version ?? 0)
}
