type SqlValue = string | number | Uint8Array | null
type SqlRow = Record<string, SqlValue>
type WorkerReply = { id: number; ok: true; rows: SqlRow[] } | { id: number; ok: false; error: string }
type TestResult = { name: string; elapsedMs: number; detail: string }

class SQLiteWorkerClient {
  private readonly worker = new Worker(new URL('./worker.ts', import.meta.url), { type: 'module' })
  private readonly pending = new Map<number, { resolve: (rows: SqlRow[]) => void; reject: (error: Error) => void }>()
  private nextId = 0
  private queue = Promise.resolve()
  readonly ready: Promise<{ sqliteVersion: string; crossOriginIsolated: boolean; vfs: string }>

  constructor() {
    this.ready = new Promise((resolve, reject) => {
      this.worker.addEventListener('message', (event: MessageEvent) => {
        const message = event.data as { type?: string; error?: string; sqliteVersion?: string; crossOriginIsolated?: boolean; vfs?: string }
        if (message.type === 'ready') {
          resolve({ sqliteVersion: message.sqliteVersion!, crossOriginIsolated: message.crossOriginIsolated!, vfs: message.vfs! })
          return
        }
        if (message.type === 'init-error') {
          reject(new Error(message.error))
          return
        }
        const reply = message as WorkerReply
        const request = this.pending.get(reply.id)
        if (!request) return
        this.pending.delete(reply.id)
        if (reply.ok) request.resolve(reply.rows)
        else request.reject(new Error(reply.error))
      })
      this.worker.addEventListener('error', (event) => reject(new Error(event.message)))
    })
  }

  exec(sql: string, bind?: SqlValue[]): Promise<SqlRow[]> {
    return this.enqueue(() => this.request(sql, bind))
  }

  transaction<T>(action: (tx: { exec: (sql: string, bind?: SqlValue[]) => Promise<SqlRow[]> }) => Promise<T>): Promise<T> {
    return this.enqueue(async () => {
      await this.request('BEGIN IMMEDIATE')
      try {
        const result = await action({ exec: (sql, bind) => this.request(sql, bind) })
        await this.request('COMMIT')
        return result
      } catch (error) {
        await this.request('ROLLBACK')
        throw error
      }
    })
  }

  private enqueue<T>(action: () => Promise<T>): Promise<T> {
    const result = this.queue.then(action)
    this.queue = result.then(() => undefined, () => undefined)
    return result
  }

  private async request(sql: string, bind?: SqlValue[]): Promise<SqlRow[]> {
    await this.ready
    const id = ++this.nextId
    return new Promise((resolve, reject) => {
      this.pending.set(id, { resolve, reject })
      this.worker.postMessage({ id, type: 'exec', sql, ...(bind ? { bind } : {}) })
    })
  }
}

const client = new SQLiteWorkerClient()
const runButton = document.querySelector<HTMLButtonElement>('#run')!
const status = document.querySelector<HTMLParagraphElement>('#status')!
const counter = document.querySelector<HTMLParagraphElement>('#counter')!
const resultBody = document.querySelector<HTMLTableSectionElement>('#results')!

const elapsed = async <T>(action: () => Promise<T>) => {
  const start = performance.now()
  const value = await action()
  return { value, elapsedMs: performance.now() - start }
}

const check = async (name: string, action: () => Promise<string>): Promise<TestResult> => {
  const { value, elapsedMs } = await elapsed(action)
  return { name, detail: value, elapsedMs }
}

const addResult = (result: TestResult) => {
  const row = document.createElement('tr')
  for (const value of [result.name, result.detail, `${result.elapsedMs.toFixed(2)} ms`]) {
    const cell = document.createElement('td')
    cell.textContent = value
    row.append(cell)
  }
  resultBody.append(row)
}

const readCount = async () => Number((await client.exec('SELECT count FROM poc_runs WHERE id = 1'))[0]?.count)

const runAll = async () => {
  runButton.disabled = true
  resultBody.replaceChildren()
  status.textContent = 'Ejecutando pruebas…'
  const tests: (() => Promise<TestResult>)[] = [
    () => check('1. Worker y opfs-sahpool', async () => {
      const state = await client.ready
      if (state.vfs !== 'opfs-sahpool') throw new Error(`VFS inesperado: ${state.vfs}`)
      if (state.crossOriginIsolated) throw new Error('La prueba no está verificando ausencia de COOP/COEP.')
      return `SQLite ${state.sqliteVersion}; ${state.vfs}; crossOriginIsolated=false`
    }),
    () => check('2. Contador persistente', async () => {
      await client.exec('UPDATE poc_runs SET count = count + 1 WHERE id = 1')
      const savedCount = await readCount()
      counter.textContent = `Ejecuciones guardadas: ${savedCount}`
      return `Guardado: ${savedCount}; recarga para confirmar`
    }),
    () => check('3. ROLLBACK sin cambios parciales', async () => {
      await client.exec('DELETE FROM poc_items WHERE value = ?', ['rollback-prueba'])
      await expectFailure(client.transaction(async (tx) => {
        await tx.exec('INSERT INTO poc_items (value) VALUES (?)', ['rollback-prueba'])
        await tx.exec('INSERT INTO tabla_que_no_existe (value) VALUES (?)', ['fallo'])
      }))
      const rows = await client.exec('SELECT COUNT(*) AS count FROM poc_items WHERE value = ?', ['rollback-prueba'])
      if (Number(rows[0]?.count) !== 0) throw new Error('El INSERT previo al error quedó guardado.')
      return 'El error revirtió todos los INSERT'
    }),
    () => check('4. Transacción externa y cola', async () => {
      await client.exec("DELETE FROM poc_items WHERE value LIKE 'cola-%'")
      let outside: Promise<SqlRow[]> | undefined
      await client.transaction(async (tx) => {
        await tx.exec('INSERT INTO poc_items (value) VALUES (?)', ['cola-a'])
        outside = client.exec("SELECT COUNT(*) AS count FROM poc_items WHERE value LIKE 'cola-%'")
        await tx.exec('INSERT INTO poc_items (value) VALUES (?)', ['cola-b'])
      })
      const rows = await outside!
      if (Number(rows[0]?.count) !== 2) throw new Error(`La operación externa vio ${String(rows[0]?.count)} filas antes del COMMIT.`)
      return 'BEGIN, dos mensajes y COMMIT; la consulta externa esperó y vio 2'
    }),
    () => check('5. Insertar 500 filas', async () => {
      await client.exec('DELETE FROM poc_items WHERE value LIKE \'fila-%\'')
      await client.transaction(async (tx) => {
        for (let index = 0; index < 500; index += 1) {
          await tx.exec('INSERT INTO poc_items (value) VALUES (?)', [`fila-${index}`])
        }
      })
      const rows = await client.exec("SELECT COUNT(*) AS count FROM poc_items WHERE value LIKE 'fila-%'")
      if (Number(rows[0]?.count) !== 500) throw new Error('No se guardaron las 500 filas.')
      return '500 filas guardadas'
    }),
    () => check('6. BLOB de 30 KB', async () => {
      const bytes = Uint8Array.from({ length: 30 * 1024 }, (_, index) => index % 256)
      await client.exec('INSERT OR REPLACE INTO poc_blobs (id, value) VALUES (1, ?)', [bytes])
      const rows = await client.exec('SELECT value FROM poc_blobs WHERE id = 1')
      const saved = rows[0]?.value
      if (!(saved instanceof Uint8Array) || saved.length !== bytes.length || saved.some((byte, index) => byte !== bytes[index])) {
        throw new Error('El BLOB leído no coincide con los 30 KB escritos.')
      }
      return `${saved.length} bytes escritos y leídos`
    }),
    () => check('7. Service Worker y WASM precargado', async () => {
      if (!('serviceWorker' in navigator)) throw new Error('El navegador no admite Service Worker.')
      await navigator.serviceWorker.register(`${import.meta.env.BASE_URL}sw.js`)
      await navigator.serviceWorker.ready
      const cacheNames = await caches.keys()
      for (const cacheName of cacheNames.filter((name) => name.includes('precache'))) {
        const cache = await caches.open(cacheName)
        const wasm = (await cache.keys()).find((request) => new URL(request.url).pathname.endsWith('.wasm'))
        if (wasm) return `WASM en ${cacheName}: ${new URL(wasm.url).pathname}`
      }
      throw new Error('No se encontró un .wasm en el precaché; ejecutar en preview tras instalar el Service Worker.')
    }),
  ]

  let failed = false
  for (const test of tests) {
    try {
      addResult(await test())
    } catch (error) {
      failed = true
      const elapsedMs = 0
      addResult({ name: 'Fallo', elapsedMs, detail: error instanceof Error ? `${error.name}: ${error.message}` : String(error) })
      status.textContent = 'Una prueba falló; revisa la tabla.'
      break
    }
  }
  if (!failed) status.textContent = 'Pruebas completadas. Recarga para comprobar el contador persistente.'
  runButton.disabled = false
}

async function expectFailure(action: Promise<unknown>) {
  try {
    await action
  } catch {
    return
  }
  throw new Error('Se esperaba un error SQL para activar el ROLLBACK.')
}

void client.ready
  .then(async () => {
    counter.textContent = `Ejecuciones guardadas: ${await readCount()}`
    status.textContent = 'Base persistente abierta. Sin cabeceras COOP/COEP.'
    runButton.disabled = false
  })
  .catch((error: unknown) => {
    status.textContent = `Error exacto al abrir SQLite: ${error instanceof Error ? error.message : String(error)}`
    console.error('Error exacto al abrir SQLite:', error)
  })

runButton.addEventListener('click', () => void runAll())
