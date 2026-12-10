// @vitest-environment node
import { describe, expect, it } from 'vitest'
import { OperationQueue } from './operation-queue'

describe('OperationQueue', () => {
  it('rechaza lo que vence en la cola y no ejecuta la operación tarde', async () => {
    const queue = new OperationQueue(15)
    let releaseFirst: (() => void) | undefined
    const firstGate = new Promise<void>((resolve) => { releaseFirst = resolve })
    const first = queue.run(async () => await firstGate)
    let ranLate = false
    const queued = queue.run(async () => { ranLate = true })

    await expect(queued).rejects.toThrow('Una operación quedó esperando dentro de una transacción. Usa los repositorios que recibe la transacción.')
    releaseFirst?.()
    await first
    await Promise.resolve()
    expect(ranLate).toBe(false)
  })
})
