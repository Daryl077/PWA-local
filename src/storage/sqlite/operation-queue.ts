const queueTimeoutMessage = 'Una operación quedó esperando dentro de una transacción. Usa los repositorios que recibe la transacción.'

export class OperationQueue {
  private tail: Promise<void> = Promise.resolve()

  constructor(private readonly timeoutMs = 10_000) {}

  run<T>(operation: () => Promise<T>): Promise<T> {
    let expired = false
    let timeoutId: ReturnType<typeof setTimeout> | undefined
    const timeout = new Promise<T>((_, reject) => {
      timeoutId = setTimeout(() => {
        expired = true
        reject(new Error(queueTimeoutMessage))
      }, this.timeoutMs)
    })

    const task = this.tail.then(async () => {
      if (expired) throw new Error(queueTimeoutMessage)
      if (timeoutId !== undefined) clearTimeout(timeoutId)
      return await operation()
    })
    this.tail = task.then(() => undefined, () => undefined)
    return Promise.race([task, timeout])
  }
}
