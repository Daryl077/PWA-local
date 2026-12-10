import sqlite3InitModule from '@sqlite.org/sqlite-wasm'
import type { SqlDriver, SqlExecutor, SqlRow, SqlValue } from './driver'
import { OperationQueue } from './operation-queue'

type SQLiteModule = Awaited<ReturnType<typeof sqlite3InitModule>>
type SQLiteDatabase = InstanceType<SQLiteModule['oo1']['DB']>
let sqliteModule: Promise<SQLiteModule> | undefined

function loadSQLiteModule(): Promise<SQLiteModule> {
  sqliteModule ??= sqlite3InitModule()
  return sqliteModule
}

export class MemoryDriver implements SqlDriver {
  private readonly queue = new OperationQueue()
  private closed = false

  private constructor(private readonly database: SQLiteDatabase) {}

  static async open(): Promise<MemoryDriver> {
    const sqlite3 = await loadSQLiteModule()
    const database = new sqlite3.oo1.DB(':memory:')
    database.exec('PRAGMA foreign_keys = ON')
    const result = database.exec({ sql: 'PRAGMA foreign_keys', rowMode: 'object', returnValue: 'resultRows' })
    if (Number(result[0]?.foreign_keys) !== 1) throw new Error('SQLite no activó las claves foráneas.')
    return new MemoryDriver(database)
  }

  execute(sql: string, parameters?: readonly SqlValue[]): Promise<void> {
    return this.queue.run(async () => {
      this.executeNow(sql, parameters)
    })
  }

  query<T extends SqlRow = SqlRow>(sql: string, parameters?: readonly SqlValue[]): Promise<T[]> {
    return this.queue.run(async () => this.queryNow<T>(sql, parameters))
  }

  transaction<T>(work: (transaction: SqlExecutor) => Promise<T>): Promise<T> {
    return this.queue.run(async () => {
      let transactionOpen = false
      try {
        this.executeNow('BEGIN IMMEDIATE')
        transactionOpen = true
        this.executeNow('PRAGMA defer_foreign_keys = ON')
        const result = await work({
          execute: async (sql, parameters) => this.executeNow(sql, parameters),
          query: async <TResult extends SqlRow = SqlRow>(sql: string, parameters?: readonly SqlValue[]) =>
            this.queryNow<TResult>(sql, parameters),
        })
        this.executeNow('COMMIT')
        transactionOpen = false
        return result
      } catch (error) {
        if (transactionOpen) {
          try {
            this.executeNow('ROLLBACK')
          } catch {
            // Conserva el error original, incluso si SQLite también rechaza el rollback.
          }
        }
        throw error
      }
    })
  }

  close(): Promise<void> {
    return this.queue.run(async () => {
      if (this.closed) return
      this.closed = true
      this.database.close()
    })
  }

  private executeNow(sql: string, parameters?: readonly SqlValue[]): void {
    this.assertOpen()
    this.database.exec({
      sql,
      ...(parameters ? { bind: [...parameters] } : {}),
      rowMode: 'object',
    })
  }

  private queryNow<T extends SqlRow>(sql: string, parameters?: readonly SqlValue[]): T[] {
    this.assertOpen()
    return this.database.exec({
      sql,
      ...(parameters ? { bind: [...parameters] } : {}),
      rowMode: 'object',
      returnValue: 'resultRows',
    }) as T[]
  }

  private assertOpen(): void {
    if (this.closed) throw new Error('El driver SQLite ya está cerrado.')
  }

}
