import { applyMigrations, readUserVersion } from './migrations'
import { WorkerDriver } from './worker-driver'

const status = document.querySelector<HTMLParagraphElement>('#status')!
const version = document.querySelector<HTMLParagraphElement>('#version')!
const result = document.querySelector<HTMLParagraphElement>('#result')!
const elapsed = document.querySelector<HTMLParagraphElement>('#elapsed')!
const reloadKey = 'sqlite-a2-last-version'

async function startMigrationCheck() {
  try {
    const driver = await WorkerDriver.open()
    const previousVersion = localStorage.getItem(reloadKey)
    const startedAt = performance.now()
    let appliedVersions: number[]
    let userVersion: number

    try {
      appliedVersions = await applyMigrations(driver)
      userVersion = await readUserVersion(driver)
    } finally {
      await driver.close()
    }

    const elapsedMs = performance.now() - startedAt
    const migrationWasSkipped = appliedVersions.length === 0
    const isReloadCheck = previousVersion === String(userVersion) && migrationWasSkipped

    version.textContent = `PRAGMA user_version: ${userVersion}`
    result.textContent = isReloadCheck
      ? 'Recarga confirmada: no se repitió ninguna migración.'
      : migrationWasSkipped
        ? 'No hay migraciones pendientes.'
        : `Aplicadas en esta apertura: ${appliedVersions.join(', ')}`
    elapsed.textContent = `Tiempo de migración y lectura de versión: ${elapsedMs.toFixed(2)} ms`
    localStorage.setItem(reloadKey, String(userVersion))
    status.textContent = 'SQLite WASM abrió OPFS y completó la comprobación.'
  } catch (error) {
    status.textContent = `Error exacto al abrir o migrar SQLite: ${error instanceof Error ? error.message : String(error)}`
    console.error(status.textContent, error)
  }
}

if ('serviceWorker' in navigator) {
  void navigator.serviceWorker.register(`${import.meta.env.BASE_URL}sw.js`).catch((error: unknown) => {
    console.warn('No se pudo registrar el Service Worker de la POC.', error)
  })
}

void startMigrationCheck()
