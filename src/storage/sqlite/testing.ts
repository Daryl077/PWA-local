import { MemoryDriver } from './memory-driver'
import { applyMigrations } from './migrations'
import { SqliteStorage } from './sqlite-storage'

export async function createTestSqliteStorage(): Promise<SqliteStorage> {
  const driver = await MemoryDriver.open()
  await applyMigrations(driver)
  return new SqliteStorage(driver)
}
