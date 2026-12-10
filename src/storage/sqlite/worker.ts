import sqlite3InitModule from '@sqlite.org/sqlite-wasm'

type RequestMessage = {
  id: number
  type: 'exec'
  sql: string
  bind?: (string | number | Uint8Array | null)[]
}

type SqliteWorkerScope = {
  onmessage: ((event: MessageEvent<RequestMessage>) => void) | null
  postMessage: (message: unknown) => void
  crossOriginIsolated: boolean
}

const workerScope = self as unknown as SqliteWorkerScope
let db: InstanceType<Awaited<ReturnType<typeof sqlite3InitModule>>['oo1']['DB']>
let queue = Promise.resolve()

const execute = (message: RequestMessage) => {
  if (!db) throw new Error('SQLite todavía no está inicializado.')
  const resultRows: Record<string, string | number | Uint8Array | null>[] = []
  db.exec({
    sql: message.sql,
    ...(message.bind ? { bind: message.bind } : {}),
    rowMode: 'object',
    resultRows,
  })
  return resultRows
}

const reportError = (error: unknown) =>
  error instanceof Error ? `${error.name}: ${error.message}` : String(error)

workerScope.onmessage = ({ data }: MessageEvent<RequestMessage>) => {
  queue = queue
    .then(() => {
      const rows = execute(data)
      workerScope.postMessage({ id: data.id, ok: true, rows })
    })
    .catch((error: unknown) => {
      workerScope.postMessage({ id: data.id, ok: false, error: reportError(error) })
    })
}

void sqlite3InitModule()
  .then(async (sqlite3) => {
    const pool = await sqlite3.installOpfsSAHPoolVfs({
      directory: '/licoreria-sqlite-a1',
      name: 'opfs-sahpool',
      preserveOnInitFailure: true,
    })
    db = new pool.OpfsSAHPoolDb('/a1-poc.sqlite3')
    db.exec(`
      CREATE TABLE IF NOT EXISTS poc_runs (id INTEGER PRIMARY KEY CHECK (id = 1), count INTEGER NOT NULL);
      INSERT OR IGNORE INTO poc_runs (id, count) VALUES (1, 0);
      CREATE TABLE IF NOT EXISTS poc_items (id INTEGER PRIMARY KEY, value TEXT NOT NULL);
      CREATE TABLE IF NOT EXISTS poc_blobs (id INTEGER PRIMARY KEY CHECK (id = 1), value BLOB NOT NULL);
    `)
    workerScope.postMessage({
      type: 'ready',
      sqliteVersion: sqlite3.version.libVersion,
      crossOriginIsolated: workerScope.crossOriginIsolated,
      vfs: pool.vfsName,
    })
  })
  .catch((error: unknown) => {
    workerScope.postMessage({ type: 'init-error', error: reportError(error) })
  })
