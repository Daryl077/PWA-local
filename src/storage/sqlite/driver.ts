export type SqlValue = string | number | null | Uint8Array
export type SqlRow = Record<string, SqlValue>

export interface SqlExecutor {
  execute(sql: string, parameters?: readonly SqlValue[]): Promise<void>
  query<T extends SqlRow = SqlRow>(sql: string, parameters?: readonly SqlValue[]): Promise<T[]>
}

export interface SqlDriver extends SqlExecutor {
  /** Serializa la transacción completa frente a consultas y otras transacciones. */
  transaction<T>(work: (transaction: SqlExecutor) => Promise<T>): Promise<T>
  close(): Promise<void>
}
