import type { SqlDriver, SqlExecutor, SqlRow, SqlValue } from './driver'

type WorkerResponse =
  | { type: 'ready'; foreignKeys: true; sqliteVersion: string }
  | { type: 'init-error'; error: string }
  | { type: 'response'; id: number; ok: true; rows: SqlRow[] }
  | { type: 'response'; id: number; ok: false; error: string }

type PendingRequest = {
  resolve: (rows: SqlRow[]) => void
  reject: (error: Error) => void
}

export class WorkerDriver implements SqlDriver {
  private readonly worker = new Worker(new URL('./driver-worker.ts', import.meta.url), { type: 'module' })
  private readonly pending = new Map<number, PendingRequest>()
  private nextId = 0
  private queue: Promise<void> = Promise.resolve()
  private closed = false
  private readonly ready: Promise<void>

  private constructor() {
    this.ready = new Promise((resolve, reject) => {
      this.worker.addEventListener('message', (event: MessageEvent<WorkerResponse>) => {
        const message = event.data
        if (message.type === 'ready') {
          resolve()
          return
        }
        if (message.type === 'init-error') {
          reject(new Error(message.error))
          return
        }
        const pending = this.pending.get(message.id)
        if (!pending) return
        this.pending.delete(message.id)
        if (message.ok) pending.resolve(message.rows)
        else pending.reject(new Error(message.error))
      })
      this.worker.addEventListener('error', (event) => {
        const error = new Error(event.message)
        reject(error)
        this.rejectPending(error)
      })
    })
  }

  static async open(): Promise<WorkerDriver> {
    const driver = new WorkerDriver()
    try {
      await driver.ready
      return driver
    } catch (error) {
      driver.worker.terminate()
      throw error
    }
  }

  execute(sql: string, parameters?: readonly SqlValue[]): Promise<void> {
    return this.enqueue(async () => {
      await this.request('execute', sql, parameters)
    })
  }

  query<T extends SqlRow = SqlRow>(sql: string, parameters?: readonly SqlValue[]): Promise<T[]> {
    return this.enqueue(async () => (await this.request('query', sql, parameters)) as T[])
  }

  transaction<T>(work: (transaction: SqlExecutor) => Promise<T>): Promise<T> {
    return this.enqueue(async () => {
      await this.request('execute', 'BEGIN IMMEDIATE')
      try {
        const result = await work({
          execute: async (sql, parameters) => {
            await this.request('execute', sql, parameters)
          },
          query: async <TResult extends SqlRow = SqlRow>(sql: string, parameters?: readonly SqlValue[]) =>
            (await this.request('query', sql, parameters)) as TResult[],
        })
        await this.request('execute', 'COMMIT')
        return result
      } catch (error) {
        await this.request('execute', 'ROLLBACK')
        throw error
      }
    })
  }

  close(): Promise<void> {
    return this.enqueue(async () => {
      if (this.closed) return
      await this.request('close', '')
      this.closed = true
      this.worker.terminate()
    })
  }

  private enqueue<T>(action: () => Promise<T>): Promise<T> {
    const result = this.queue.then(action)
    this.queue = result.then(() => undefined, () => undefined)
    return result
  }

  private async request(operation: 'execute' | 'query' | 'close', sql: string, parameters?: readonly SqlValue[]): Promise<SqlRow[]> {
    await this.ready
    if (this.closed) throw new Error('El driver SQLite ya está cerrado.')
    const id = ++this.nextId
    return new Promise((resolve, reject) => {
      this.pending.set(id, { resolve, reject })
      this.worker.postMessage({
        id,
        operation,
        sql,
        ...(parameters ? { parameters: [...parameters] } : {}),
      })
    })
  }

  private rejectPending(error: Error): void {
    for (const pending of this.pending.values()) pending.reject(error)
    this.pending.clear()
  }
}
