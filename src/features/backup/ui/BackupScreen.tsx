import { useCallback, useState } from 'react'

import type { BackupService } from '../../../contracts/services'

export type BackupScreenProps = {
  backupService: BackupService
  onRestored?: (message: string) => void
}

const EXPORT_FILE_NAME = 'respaldo-licoreria.json'

export function BackupScreen({ backupService, onRestored }: BackupScreenProps) {
  const [status, setStatus] = useState<'idle' | 'success' | 'error'>('idle')
  const [message, setMessage] = useState<string>('')
  const [importFile, setImportFile] = useState<File | null>(null)

  const handleExport = useCallback(async () => {
    setStatus('idle')
    setMessage('')
    try {
      const blob = await backupService.exportBackup()
      const file = new File([blob], EXPORT_FILE_NAME, { type: 'application/json' })
      const shared = await tryShare(file)
      if (!shared) downloadBackup(blob)
      setStatus('success')
      setMessage('Respaldo exportado. Guarda el archivo fuera del dispositivo.')
    } catch {
      setStatus('error')
      setMessage('No se pudo exportar el respaldo. Inténtalo de nuevo.')
    }
  }, [backupService])

  const handleImport = async () => {
    if (!importFile) return
    setStatus('idle')
    setMessage('')

    const confirmed = window.confirm(
      '¿Está seguro de que desea reemplazar todos los datos por este respaldo?\nEsta acción no se puede deshacer.',
    )
    if (!confirmed) return

    try {
      const result = await backupService.importBackup(importFile)
      if (!result.ok) {
        setStatus('error')
        setMessage(`${result.error.what} ${result.error.why} ${result.error.how}`)
        return
      }
      setStatus('success')
      const message = restoredMessage(result.value.usersNeedingPassword)
      setMessage(message)
      onRestored?.(message)
    } catch {
      setStatus('error')
      setMessage('No se pudo importar el respaldo. Inténtalo de nuevo.')
    }
  }

  return (
    <div className="mx-auto max-w-md space-y-6">
      <section className="rounded-xl border border-stone-200 bg-white p-5">
        <h2 className="text-lg font-semibold text-stone-900">Exportar respaldo</h2>
        <p className="mt-2 text-sm text-stone-600">
          Guarda una copia de seguridad de todo el inventario, ventas, caja y catálogo. La contraseña de los usuarios no se incluye en el archivo.
        </p>
        <button
          onClick={handleExport}
          className="mt-4 min-h-11 w-full rounded-lg bg-amber-600 px-5 font-medium text-white hover:bg-amber-700 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-amber-600"
        >
          Exportar respaldo ahora
        </button>
      </section>

      <section className="rounded-xl border border-stone-200 bg-white p-5">
        <h2 className="text-lg font-semibold text-stone-900">Importar respaldo</h2>
        <p className="mt-2 text-sm text-stone-600">
          Selecciona un archivo de respaldo exportado por esta aplicación. Se reemplazarán todos los datos del dispositivo.
        </p>
        <input
          id="backup-screen-file"
          type="file"
          accept=".json"
          aria-label="Archivo de respaldo"
          onChange={(event) => {
            const file = event.target.files?.[0] ?? null
            setImportFile(file)
            if (!file) setStatus('idle')
          }}
          className="mt-2 block w-full text-sm text-stone-700 file:mr-4 file:py-2 file:px-4 file:rounded-lg file:border file:border-stone-300 file:text-stone-700 file:hover:bg-stone-50"
        />
        <button
          onClick={handleImport}
          disabled={!importFile}
          className="mt-3 min-h-11 w-full rounded-lg bg-amber-600 px-5 font-medium text-white hover:bg-amber-700 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-amber-600 disabled:opacity-50 disabled:cursor-not-allowed"
        >
          Importar respaldo
        </button>
      </section>

      {status === 'success' ? (
        <p className="rounded-lg bg-green-50 p-3 text-sm text-green-800">{message}</p>
      ) : null}
      {status === 'error' ? (
        <p role="alert" className="rounded-lg bg-red-50 p-3 text-sm text-red-800">{message}</p>
      ) : null}
    </div>
  )
}

function restoredMessage(usersNeedingPassword: number): string {
  const pending =
    usersNeedingPassword === 1
      ? '1 usuario debe recibir una contraseña nueva del Dueño.'
      : `${usersNeedingPassword} usuarios deben recibir una contraseña nueva del Dueño.`

  return `Respaldo restaurado. Entra con tu contraseña actual. ${pending}`
}

async function tryShare(file: File): Promise<boolean> {
  if (typeof navigator.share !== 'function') return false
  try {
    await navigator.share({
      files: [file],
      title: 'Respaldo de la licorería',
      text: 'Copia de seguridad de inventario, ventas y caja.',
    } as ShareData)
    return true
  } catch {
    return false
  }
}

function downloadBackup(blob: Blob): void {
  const url = URL.createObjectURL(blob)
  const anchor = document.createElement('a')
  anchor.href = url
  anchor.download = EXPORT_FILE_NAME
  document.body.appendChild(anchor)
  anchor.click()
  document.body.removeChild(anchor)
  URL.revokeObjectURL(url)
}
