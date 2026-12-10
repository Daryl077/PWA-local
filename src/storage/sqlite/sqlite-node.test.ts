// @vitest-environment node
import { describe, expect, it } from 'vitest'
import sqlite3InitModule from '@sqlite.org/sqlite-wasm'

describe('SQLite WASM en Node', () => {
  it('abre una base en memoria y guarda filas y BLOB', async () => {
    const sqlite3 = await sqlite3InitModule()
    const db = new sqlite3.oo1.DB(':memory:')

    try {
      db.exec('CREATE TABLE poc (id INTEGER PRIMARY KEY, payload BLOB)')
      db.exec('INSERT INTO poc (payload) VALUES (?)', {
        bind: [new Uint8Array([1, 2, 3])],
      })

      const rows = db.exec('SELECT payload FROM poc', {
        rowMode: 'array',
        returnValue: 'resultRows',
      })

      expect(rows).toEqual([[new Uint8Array([1, 2, 3])]])
    } finally {
      db.close()
    }
  })
})
