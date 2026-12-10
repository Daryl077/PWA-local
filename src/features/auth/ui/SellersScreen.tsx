import { useEffect, useState, type FormEvent } from 'react'

import type { AppError } from '../../../contracts/common'
import type { UserInfo } from '../../../contracts/entities'
import type { AuthService } from '../../../contracts/services'
import { passwordInputSchema, sellerInputSchema } from '../domain/seller-input'
import { RoleGuard } from './guards'

type Props = {
  auth: AuthService
}

const fieldClasses =
  'mt-1 min-h-11 w-full rounded-lg border border-stone-300 bg-white px-3 text-base ' +
  'focus:border-amber-600 focus:outline-2 focus:outline-offset-1 focus:outline-amber-600'

/** Gestión de vendedores: listar, crear, activar y desactivar (RF-SEG-03, RF-SEG-02). */
export function SellersScreen({ auth }: Props) {
  return (
    <RoleGuard can={(action) => auth.can(action)} action="manage_sellers">
      <SellersPanel auth={auth} />
    </RoleGuard>
  )
}

function SellersPanel({ auth }: Props) {
  const [sellers, setSellers] = useState<readonly UserInfo[]>([])
  const [isLoading, setIsLoading] = useState(true)
  const [name, setName] = useState('')
  const [password, setPassword] = useState('')
  const [errorMessage, setErrorMessage] = useState<string | null>(null)
  const [isSaving, setIsSaving] = useState(false)
  const [togglingId, setTogglingId] = useState<string | null>(null)
  const [resettingSellerId, setResettingSellerId] = useState<string | null>(null)
  const [resetPassword, setResetPassword] = useState('')
  const [successMessage, setSuccessMessage] = useState<string | null>(null)

  useEffect(() => {
    let cancelled = false

    async function loadSellers() {
      setIsLoading(true)
      try {
        const loaded = await auth.listSellers()
        if (!cancelled) setSellers(loaded)
      } catch {
        if (!cancelled) {
          setErrorMessage(
            'No se pudo cargar la lista de vendedores. Vuelve a abrir esta pantalla.',
          )
        }
      } finally {
        if (!cancelled) setIsLoading(false)
      }
    }

    void loadSellers()
    return () => {
      cancelled = true
    }
  }, [auth])

  async function handleCreate(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setErrorMessage(null)

    const parsed = sellerInputSchema.safeParse({ name, password })
    if (!parsed.success) {
      setErrorMessage(parsed.error.issues[0]?.message ?? 'Los datos del vendedor no son válidos.')
      return
    }

    setIsSaving(true)
    try {
      const result = await auth.createSeller(parsed.data.name, parsed.data.password)
      if (!result.ok) {
        setErrorMessage(formatError(result.error))
        return
      }
      setName('')
      setPassword('')
      setSellers(await auth.listSellers())
    } catch {
      setErrorMessage(
        'No se pudo crear el vendedor porque el dispositivo no respondió. Inténtalo otra vez.',
      )
    } finally {
      setIsSaving(false)
    }
  }

  async function handleToggleActive(seller: UserInfo) {
    setErrorMessage(null)
    setTogglingId(seller.id)

    try {
      const result = await auth.setSellerActive(seller.id, !seller.active)
      if (!result.ok) {
        setErrorMessage(formatError(result.error))
        return
      }
      setSellers(await auth.listSellers())
    } catch {
      setErrorMessage(
        'No se pudo cambiar el estado del vendedor porque el dispositivo no respondió. Inténtalo otra vez.',
      )
    } finally {
      setTogglingId(null)
    }
  }

  async function handleResetPassword(event: FormEvent<HTMLFormElement>, seller: UserInfo) {
    event.preventDefault()
    setErrorMessage(null)
    setSuccessMessage(null)

    const parsed = passwordInputSchema.safeParse(resetPassword)
    if (!parsed.success) {
      setErrorMessage(parsed.error.issues[0]?.message ?? 'La contraseña no es válida.')
      return
    }

    setIsSaving(true)
    try {
      const result = await auth.resetSellerPassword(seller.id, parsed.data)
      if (!result.ok) {
        setErrorMessage(formatError(result.error))
        return
      }
      setResetPassword('')
      setResettingSellerId(null)
      setSuccessMessage('Contraseña actualizada.')
    } catch {
      setErrorMessage(
        'No se pudo restablecer la contraseña porque el dispositivo no respondió. Inténtalo otra vez.',
      )
    } finally {
      setIsSaving(false)
    }
  }

  if (isLoading) {
    return <p role="status">Cargando vendedores…</p>
  }

  return (
    <main className="flex-1 px-4 pt-6 pb-24 md:px-8 md:pt-8 md:pb-8">
      <h1 className="text-2xl font-semibold text-stone-900">Vendedores</h1>
      <p className="mt-2 max-w-prose text-stone-600">
        Crea cuentas para el personal y actívalas o desactívalas cuando haga falta.
      </p>

      <form className="mt-6 max-w-md space-y-4" onSubmit={handleCreate} noValidate>
        <div>
          <label htmlFor="seller-name" className="block text-sm font-medium text-stone-800">
            Nombre
          </label>
          <input
            id="seller-name"
            className={fieldClasses}
            type="text"
            autoComplete="off"
            value={name}
            onChange={(event) => setName(event.target.value)}
          />
        </div>

        <div>
          <label htmlFor="seller-password" className="block text-sm font-medium text-stone-800">
            Contraseña
          </label>
          <input
            id="seller-password"
            className={fieldClasses}
            type="password"
            autoComplete="new-password"
            aria-describedby="seller-password-hint"
            value={password}
            onChange={(event) => setPassword(event.target.value)}
          />
          <p id="seller-password-hint" className="mt-1 text-xs text-stone-500">
            Al menos 8 caracteres.
          </p>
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
          {isSaving ? 'Creando…' : 'Crear vendedor'}
        </button>
      </form>

      {sellers.length === 0 ? (
        <p className="mt-8 text-stone-600">Todavía no hay vendedores.</p>
      ) : (
        <ul className="mt-8 max-w-md divide-y divide-stone-200 rounded-xl border border-stone-200 bg-white">
          {sellers.map((seller) => (
            <li key={seller.id} className="space-y-3 px-4 py-3">
              <div className="flex items-center justify-between gap-3">
                <div>
                  <p className="font-medium text-stone-900">{seller.name}</p>
                  <p className="text-sm text-stone-600">{seller.active ? 'Activo' : 'Inactivo'}</p>
                </div>
                <div className="flex flex-wrap justify-end gap-2">
                  <button
                    type="button"
                    disabled={togglingId === seller.id}
                    aria-label={
                      seller.active ? `Desactivar ${seller.name}` : `Activar ${seller.name}`
                    }
                    className="min-h-11 shrink-0 rounded-lg border border-stone-300 px-4 text-sm font-medium text-stone-800 hover:bg-stone-50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-amber-600 disabled:opacity-60"
                    onClick={() => void handleToggleActive(seller)}
                  >
                    {seller.active ? 'Desactivar' : 'Activar'}
                  </button>
                  <button
                    type="button"
                    className="min-h-11 shrink-0 rounded-lg border border-stone-300 px-4 text-sm font-medium text-stone-800 hover:bg-stone-50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-amber-600"
                    onClick={() => {
                      setResettingSellerId(seller.id)
                      setResetPassword('')
                      setErrorMessage(null)
                    }}
                  >
                    Restablecer contraseña de {seller.name}
                  </button>
                </div>
              </div>
              {resettingSellerId === seller.id ? (
                <form
                  className="max-w-md space-y-2 rounded-lg bg-stone-50 p-3"
                  onSubmit={(event) => void handleResetPassword(event, seller)}
                  noValidate
                >
                  <label
                    htmlFor={`seller-new-password-${seller.id}`}
                    className="block text-sm font-medium text-stone-800"
                  >
                    Nueva contraseña para {seller.name}
                  </label>
                  <input
                    id={`seller-new-password-${seller.id}`}
                    className={fieldClasses}
                    type="password"
                    autoComplete="new-password"
                    value={resetPassword}
                    onChange={(event) => setResetPassword(event.target.value)}
                  />
                  <button
                    type="submit"
                    disabled={isSaving}
                    className="min-h-11 rounded-lg bg-amber-600 px-4 font-medium text-white hover:bg-amber-700 disabled:opacity-60"
                  >
                    Guardar contraseña de {seller.name}
                  </button>
                </form>
              ) : null}
            </li>
          ))}
        </ul>
      )}
      {successMessage ? <p role="status" className="mt-4 text-sm text-green-800">{successMessage}</p> : null}
    </main>
  )
}

function formatError(error: AppError): string {
  return `${error.why} ${error.how}`
}
