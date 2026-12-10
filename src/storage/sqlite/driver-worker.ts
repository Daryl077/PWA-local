import sqlite3InitModule from '@sqlite.org/sqlite-wasm'
import type { SqlRow, SqlValue } from './driver'

type DriverRequest = {
  id: number
  operation: 'execute' | 'query' | 'close'
  sql: string
  parameters?: SqlValue[]
}

type DriverWorkerScope = {
  onmessage: ((event: MessageEvent<DriverRequest>) => void) | null
  postMessage: (message: unknown) => void
}

const workerScope = self as unknown as DriverWorkerScope
type SQLiteModule = Awaited<ReturnType<typeof sqlite3InitModule>>
type SQLiteDatabase = InstanceType<SQLiteModule['oo1']['DB']>

let database: SQLiteDatabase
let queue = Promise.resolve()

function runSql(request: DriverRequest): SqlRow[] {
  const rows: SqlRow[] = []
  database.exec({
    sql: request.sql,
    ...(request.parameters ? { bind: request.parameters } : {}),
    rowMode: 'object',
    resultRows: rows,
  })
  return rows
}

function errorMessage(error: unknown): string {
  return error instanceof Error ? `${error.name}: ${error.message}` : String(error)
}

workerScope.onmessage = (event) => {
  const request = event.data
  queue = queue
    .then(() => {
      if (request.operation === 'close') {
        database.close()
        workerScope.postMessage({ type: 'response', id: request.id, ok: true, rows: [] })
        return
      }
      const rows = runSql(request)
      workerScope.postMessage({ type: 'response', id: request.id, ok: true, rows })
    })
    .catch((error: unknown) => {
      workerScope.postMessage({ type: 'response', id: request.id, ok: false, error: errorMessage(error) })
    })
}

void (async () => {
  try {
    const sqlite3 = await sqlite3InitModule()
    const pool = await sqlite3.installOpfsSAHPoolVfs({
      directory: '/licoreria-sqlite-data',
      name: 'opfs-sahpool',
      preserveOnInitFailure: true,
    })
    database = new pool.OpfsSAHPoolDb('/licoreria.sqlite3')
    database.exec('PRAGMA foreign_keys = ON')
    const result = database.exec({ sql: 'PRAGMA foreign_keys', rowMode: 'object', returnValue: 'resultRows' })
    if (Number(result[0]?.foreign_keys) !== 1) throw new Error('SQLite no activó las claves foráneas.')
    workerScope.postMessage({
      type: 'ready',
      foreignKeys: true,
      sqliteVersion: sqlite3.version.libVersion,
    })
  } catch (error) {
    workerScope.postMessage({ type: 'init-error', error: errorMessage(error) })
  }
})()
