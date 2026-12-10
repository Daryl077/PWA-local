import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { registerSW } from 'virtual:pwa-register'

import { AppRoot } from './app-root'
import { openAppStorage } from './app/services'
import { AuthServiceImpl } from './features/auth'
import { requestPersistentStorage } from './features/system'
import './index.css'

const DATABASE_LOCK = 'licoreria-sqlite-database'
const OTHER_TAB_MESSAGE = 'La app ya está abierta en otra pestaña o ventana. Ciérrala y vuelve a intentarlo.'
const rootElement = document.getElementById('root')

if (!rootElement) {
  throw new Error('No se encontró el elemento #root. Revisa que index.html tenga <div id="root"></div>.')
}

const root = createRoot(rootElement)
root.render(
  <StrictMode>
    <StartupScreen />
  </StrictMode>,
)

void requestPersistentStorage()
void startApplication()

async function startApplication(): Promise<void> {
  try {
    if ('locks' in navigator && navigator.locks) {
      await openWithExclusiveLock()
    } else {
      await renderApplication()
    }
  } catch (error) {
    const technical = technicalMessage(error)
    const message = isDatabaseBusy(error) ? OTHER_TAB_MESSAGE :
      'No se pudo abrir la base de datos. Revisa que el navegador permita almacenamiento para este sitio e inténtalo de nuevo.'
    root.render(
      <StartupScreen error={message} technical={technical} />,
    )
  }
}

async function openWithExclusiveLock(): Promise<void> {
  const deadline = Date.now() + 2_000

  while (Date.now() < deadline) {
    const outcome = await navigator.locks.request(
      DATABASE_LOCK,
      { mode: 'exclusive', ifAvailable: true },
      async (lock) => {
        if (!lock) return 'busy' as const
        await renderApplication()
        await new Promise<void>((resolve) => {
          window.addEventListener('pagehide', () => resolve(), { once: true })
        })
        return 'started' as const
      },
    )

    if (outcome === 'started') return
    await new Promise((resolve) => window.setTimeout(resolve, 100))
  }

  throw new Error('navigator.locks: lock de la base no disponible después de 2 segundos.')
}

async function renderApplication(): Promise<void> {
  const { storage, schemaVersion } = await openAppStorage()
  const auth = new AuthServiceImpl(storage)
  root.render(
    <StrictMode>
      <AppRoot storage={storage} auth={auth} schemaVersion={schemaVersion} />
    </StrictMode>,
  )
}

function isDatabaseBusy(error: unknown): boolean {
  const message = technicalMessage(error).toLowerCase()
  return /(?:database|sqlite|opfs|sahpool).{0,80}(?:locked|busy|in use|exclusive access)|(?:locked|busy|in use|exclusive access).{0,80}(?:database|sqlite|opfs|sahpool)/.test(message)
}

function technicalMessage(error: unknown): string {
  return error instanceof Error ? `${error.name}: ${error.message}` : String(error)
}

export function StartupScreen({ error, technical }: { error?: string; technical?: string }) {
  return (
    <main className="grid min-h-dvh place-items-center bg-stone-100 p-6 text-stone-900">
      <section className="w-full max-w-lg rounded-xl border border-stone-200 bg-white p-6 shadow-sm">
        <h1 className="text-xl font-semibold">Licorería</h1>
        {error ? (
          <>
            <p role="alert" className="mt-4 text-sm text-red-800">{error}</p>
            <p className="mt-3 break-words text-xs text-stone-500">Detalle técnico: {technical}</p>
          </>
        ) : (
          <p role="status" className="mt-4 text-sm text-stone-700">Abriendo la base de datos local. Espera un momento.</p>
        )}
      </section>
    </main>
  )
}

// El Service Worker generado por vite-plugin-pwa da el modo sin conexión.
if ('serviceWorker' in navigator) {
  registerSW({ immediate: true })
}
