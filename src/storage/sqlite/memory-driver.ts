import sqlite3InitModule from '@sqlite.org/sqlite-wasm'
import type { SqlDriver, SqlExecutor, SqlRow, SqlValue } from './driver'

type SQLiteModule = Awaited<ReturnType<typeof sqlite3InitModule>>
type SQLiteDatabase = InstanceType<SQLiteModule['oo1']['DB']>

export class MemoryDriver implements SqlDriver {
  private queue: Promise<void> = Promise.resolve()
  private closed = false

  private constructor(private readonly database: SQLiteDatabase) {}

  static async open(): Promise<MemoryDriver> {
    const sqlite3 = await sqlite3InitModule()
    const database = new sqlite3.oo1.DB(':memory:')
    database.exec('PRAGMA foreign_keys = ON')
    const result = database.exec({ sql: 'PRAGMA foreign_keys', rowMode: 'object', returnValue: 'resultRows' })
    if (Number(result[0]?.foreign_keys) !== 1) throw new Error('SQLite no activó las claves foráneas.')
    return new MemoryDriver(database)
  }

  execute(sql: string, parameters?: readonly SqlValue[]): Promise<void> {
    return this.enqueue(async () => {
      this.executeNow(sql, parameters)
    })
  }

  query<T extends SqlRow = SqlRow>(sql: string, parameters?: readonly SqlValue[]): Promise<T[]> {
    return this.enqueue(async () => this.queryNow<T>(sql, parameters))
  }

  transaction<T>(work: (transaction: SqlExecutor) => Promise<T>): Promise<T> {
    return this.enqueue(async () => {
      this.executeNow('BEGIN IMMEDIATE')
      try {
        const result = await work({
          execute: async (sql, parameters) => this.executeNow(sql, parameters),
          query: async <TResult extends SqlRow = SqlRow>(sql: string, parameters?: readonly SqlValue[]) =>
            this.queryNow<TResult>(sql, parameters),
        })
        this.executeNow('COMMIT')
        return result
      } catch (error) {
        this.executeNow('ROLLBACK')
        throw error
      }
    })
  }

  close(): Promise<void> {
    return this.enqueue(async () => {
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

  private enqueue<T>(action: () => Promise<T>): Promise<T> {
    const result = this.queue.then(action)
    this.queue = result.then(() => undefined, () => undefined)
    return result
  }
}
