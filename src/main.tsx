import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { registerSW } from 'virtual:pwa-register'

import { AppRoot } from './app-root'
import { AuthServiceImpl } from './features/auth'
import { requestPersistentStorage } from './features/system'
import { StorageImpl } from './storage/storage'
import './index.css'

// RNF-PLA-06: los datos pueden borrarse solos, sobre todo en iOS.
// Se pide al iniciar, sin bloquear el arranque de la interfaz.
void requestPersistentStorage()

const storage = new StorageImpl()
const auth = new AuthServiceImpl(storage)

const rootElement = document.getElementById('root')

if (!rootElement) {
  throw new Error(
    'No se encontró el elemento #root. Revisa que index.html tenga <div id="root"></div>.',
  )
}

createRoot(rootElement).render(
  <StrictMode>
    <AppRoot storage={storage} auth={auth} />
  </StrictMode>,
)

// El Service Worker generado por vite-plugin-pwa da el modo sin conexión.
// Si el navegador no lo soporta, la app sigue funcionando con normalidad.
if ('serviceWorker' in navigator) {
  registerSW({ immediate: true })
}
