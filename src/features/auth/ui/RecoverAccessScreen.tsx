import { useState, type FormEvent } from 'react'

import type { Result } from '../../../contracts/common'
import type { UserInfo } from '../../../contracts/entities'
import type { RecoveryInput } from '../domain/first-run'

type Props = {
  onRecover: (input: RecoveryInput) => Promise<Result<UserInfo>>
}

const fieldClasses =
  'mt-1 min-h-11 w-full rounded-lg border border-stone-300 px-3 text-base ' +
  'focus:border-amber-600 focus:outline-2 focus:outline-offset-1 focus:outline-amber-600'

/**
 * Última puerta de acceso local (P1-05). Solo se muestra cuando ningún Dueño
 * activo tiene una contraseña válida, así que el dispositivo ya no es usable.
 */
export function RecoverAccessScreen({ onRecover }: Props) {
  const [password, setPassword] = useState('')
  const [confirmation, setConfirmation] = useState('')
  const [errorMessage, setErrorMessage] = useState<string | null>(null)
  const [isSaving, setIsSaving] = useState(false)

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setErrorMessage(null)

    if (password !== confirmation) {
      setErrorMessage('Las contraseñas no coinciden. Escríbelas otra vez.')
      return
    }

    setIsSaving(true)

    try {
      const result = await onRecover({ password })
      if (!result.ok) {
        setErrorMessage(`${result.error.why} ${result.error.how}`)
        setIsSaving(false)
      }
    } catch {
      setErrorMessage(
        'No se pudo restablecer la contraseña porque el dispositivo no respondió. Inténtalo otra vez.',
      )
      setIsSaving(false)
    }
  }

  return (
    <main className="flex min-h-dvh items-center justify-center bg-stone-100 px-4 py-8">
      <section className="w-full max-w-md rounded-2xl bg-white p-6 shadow-sm">
        <p className="text-sm font-semibold tracking-wide text-amber-700 uppercase">Licorería</p>
        <h1 className="mt-1 text-2xl font-semibold text-stone-900">Recuperar acceso</h1>
        <p className="mt-2 text-stone-600">
          Ninguna cuenta del Dueño tiene una contraseña válida en este dispositivo. Define una
          contraseña nueva para volver a entrar.
        </p>

        <form className="mt-6 space-y-4" onSubmit={handleSubmit} noValidate>
          <div>
            <label
              htmlFor="recover-password"
              className="block text-sm font-medium text-stone-800"
            >
              Nueva contraseña
            </label>
            <input
              id="recover-password"
              className={fieldClasses}
              type="password"
              autoComplete="new-password"
              aria-describedby="recover-password-hint"
              value={password}
              onChange={(event) => setPassword(event.target.value)}
            />
            <p id="recover-password-hint" className="mt-1 text-xs text-stone-500">
              Al menos 8 caracteres.
            </p>
          </div>

          <div>
            <label
              htmlFor="recover-confirmation"
              className="block text-sm font-medium text-stone-800"
            >
              Repite la contraseña
            </label>
            <input
              id="recover-confirmation"
              className={fieldClasses}
              type="password"
              autoComplete="new-password"
              value={confirmation}
              onChange={(event) => setConfirmation(event.target.value)}
            />
          </div>

          {errorMessage ? (
            <p role="alert" className="rounded-lg bg-red-50 p-3 text-sm text-red-800">
              {errorMessage}
            </p>
          ) : null}

          <button
            type="submit"
            disabled={isSaving}
            className="min-h-11 w-full rounded-lg bg-amber-600 px-5 font-medium text-white hover:bg-amber-700 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-amber-600 disabled:opacity-60"
          >
            {isSaving ? 'Guardando…' : 'Guardar contraseña'}
          </button>
        </form>
      </section>
    </main>
  )
}
