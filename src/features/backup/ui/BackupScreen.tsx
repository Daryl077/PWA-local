import { useCallback, useEffect, useState, type FormEvent } from 'react'
import { z } from 'zod'

import type { Setting } from '../../../contracts/entities'
import type { BackupService } from '../../../contracts/services'
import type { Repository, StorageSnapshot } from '../../../contracts/storage'
import { previewBackupFile, type BackupPreview } from '../domain/backup-service'
import { ConfirmationDialog } from '../../../shared/confirmation-dialog'

export type BackupScreenProps = {
  backupService: BackupService
  getCurrentSnapshot?: () => Promise<StorageSnapshot>
  settings?: Repository<Setting>
  onAutoLockMinutesChange?: (minutes: number) => void
  onRestored?: (message: string) => void
}

const EXPORT_FILE_NAME = 'respaldo-licoreria.json'
const AUTO_LOCK_SETTING_ID = 'auto-lock-minutes'
const DEFAULT_AUTO_LOCK_MINUTES = 5
const autoLockMinutesSchema = z.number().int().min(0)

export function BackupScreen({
  backupService,
  getCurrentSnapshot,
  settings,
  onAutoLockMinutesChange,
  onRestored,
}: BackupScreenProps) {
  const [status, setStatus] = useState<'idle' | 'success' | 'error'>('idle')
  const [message, setMessage] = useState<string>('')
  const [importFile, setImportFile] = useState<File | null>(null)
  const [autoLockMinutes, setAutoLockMinutes] = useState(String(DEFAULT_AUTO_LOCK_MINUTES))
  const [securityMessage, setSecurityMessage] = useState<string | null>(null)
  const [dialog, setDialog] = useState<'backup' | 'replace' | null>(null)
  const [backupPreview, setBackupPreview] = useState<BackupPreview | null>(null)
  const [currentCounts, setCurrentCounts] = useState({ products: 0, sales: 0, users: 0 })
  const [preBackupError, setPreBackupError] = useState<string | null>(null)
  const [isProcessingBackup, setIsProcessingBackup] = useState(false)

  useEffect(() => {
    let cancelled = false
    if (!settings) return

    void settings
      .get(AUTO_LOCK_SETTING_ID)
      .then((setting) => {
        const parsed = autoLockMinutesSchema.safeParse(setting?.value)
        if (!cancelled && parsed.success) setAutoLockMinutes(String(parsed.data))
      })
      .catch(() => {
        if (!cancelled) setSecurityMessage('No se pudo cargar el ajuste de seguridad.')
      })
    return () => {
      cancelled = true
    }
  }, [settings])

  const handleExport = useCallback(async () => {
    setStatus('idle')
    setMessage('')
    setIsProcessingBackup(true)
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
    } finally {
      setIsProcessingBackup(false)
    }
  }, [backupService])

  const handleImport = async () => {
    if (!importFile) return
    setStatus('idle')
    setMessage('')
    setIsProcessingBackup(true)
    try {
      const preview = await previewBackupFile(importFile)
      if (!preview.ok) {
        setStatus('error')
        setMessage(`${preview.error.what} ${preview.error.why} ${preview.error.how}`)
        return
      }
      if (!getCurrentSnapshot) {
        setStatus('error')
        setMessage('No se pudo consultar los datos actuales. Vuelve a abrir la pantalla de respaldo e inténtalo de nuevo.')
        return
      }
      const snapshot = await getCurrentSnapshot()
      setBackupPreview(preview.value)
      setCurrentCounts({
        products: snapshot.products.length,
        sales: snapshot.sales.length,
        users: snapshot.users.length,
      })
      try {
        const blob = await backupService.exportBackup()
        const file = new File([blob], EXPORT_FILE_NAME, { type: 'application/json' })
        const shared = await tryShare(file)
        if (!shared) downloadBackup(blob)
        setPreBackupError(null)
      } catch {
        setPreBackupError('No se pudo crear la copia previa. Puedes cancelar o continuar sin ella.')
      }
      setDialog('backup')
    } catch {
      setStatus('error')
      setMessage('No se pudieron consultar los datos actuales para preparar el reemplazo. Inténtalo de nuevo.')
    } finally {
      setIsProcessingBackup(false)
    }
  }

  const continueToReplacement = () => setDialog('replace')

  const handleConfirmedImport = async () => {
    if (!importFile) return
    setDialog(null)
    setIsProcessingBackup(true)
    try {
      const result = await backupService.importBackup(importFile)
      if (!result.ok) {
        setStatus('error')
        setMessage(`${result.error.what} ${result.error.why} ${result.error.how}`)
        return
      }
      setStatus('success')
      const restored = restoredMessage(result.value.usersNeedingPassword)
      setMessage(restored)
      onRestored?.(restored)
    } catch {
      setStatus('error')
      setMessage('No se pudo importar el respaldo. Inténtalo de nuevo.')
    } finally {
      setIsProcessingBackup(false)
    }
  }

  async function handleSaveSecurity(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!settings) return
    setSecurityMessage(null)

    const value = Number(autoLockMinutes)
    const parsed = autoLockMinutesSchema.safeParse(value)
    if (!autoLockMinutes.trim() || !parsed.success) {
      setSecurityMessage('Escribe un número entero igual o mayor a cero.')
      return
    }

    try {
      await settings.put({ id: AUTO_LOCK_SETTING_ID, value: parsed.data })
      setAutoLockMinutes(String(parsed.data))
      onAutoLockMinutesChange?.(parsed.data)
      setSecurityMessage('Ajuste de seguridad guardado.')
    } catch {
      setSecurityMessage('No se pudo guardar el ajuste de seguridad. Inténtalo otra vez.')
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
          disabled={isProcessingBackup}
          className="mt-4 min-h-11 w-full rounded-lg bg-amber-600 px-5 font-medium text-white hover:bg-amber-700 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-amber-600 disabled:cursor-not-allowed disabled:opacity-50"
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
          disabled={isProcessingBackup}
          onChange={(event) => {
            const file = event.target.files?.[0] ?? null
            setImportFile(file)
            setDialog(null)
            setBackupPreview(null)
            if (!file) setStatus('idle')
          }}
          className="mt-2 block w-full text-sm text-stone-700 file:mr-4 file:py-2 file:px-4 file:rounded-lg file:border file:border-stone-300 file:text-stone-700 file:hover:bg-stone-50"
        />
        <button
          onClick={handleImport}
          disabled={!importFile || isProcessingBackup}
          className="mt-3 min-h-11 w-full rounded-lg bg-amber-600 px-5 font-medium text-white hover:bg-amber-700 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-amber-600 disabled:opacity-50 disabled:cursor-not-allowed"
        >
          Importar respaldo
        </button>
      </section>

      {isProcessingBackup ? (
        <p role="status" className="rounded-lg bg-amber-50 p-3 text-sm text-amber-900">
          Procesando el respaldo, no cierres la app
        </p>
      ) : null}

      {settings ? (
        <section className="rounded-xl border border-stone-200 bg-white p-5">
          <h2 className="text-lg font-semibold text-stone-900">Seguridad</h2>
          <form className="mt-3 space-y-3" onSubmit={(event) => void handleSaveSecurity(event)}>
            <div>
              <label htmlFor="auto-lock-minutes" className="block text-sm font-medium text-stone-800">
                Bloqueo automático (minutos)
              </label>
              <input
                id="auto-lock-minutes"
                type="number"
                min="0"
                step="1"
                value={autoLockMinutes}
                onChange={(event) => setAutoLockMinutes(event.target.value)}
                className="mt-1 min-h-11 w-full rounded-lg border border-stone-300 px-3 text-base"
              />
              <p className="mt-1 text-xs text-stone-500">Usa 0 para desactivar el bloqueo automático.</p>
            </div>
            {securityMessage ? (
              <p role={securityMessage.includes('No se pudo') || securityMessage.startsWith('Escribe') ? 'alert' : 'status'}>
                {securityMessage}
              </p>
            ) : null}
            <button
              type="submit"
              disabled={isProcessingBackup}
              className="min-h-11 rounded-lg bg-amber-600 px-4 font-medium text-white hover:bg-amber-700"
            >
              Guardar seguridad
            </button>
          </form>
        </section>
      ) : null}

      {status === 'success' ? (
        <p className="rounded-lg bg-green-50 p-3 text-sm text-green-800">{message}</p>
      ) : null}
      {status === 'error' ? (
        <p role="alert" className="rounded-lg bg-red-50 p-3 text-sm text-red-800">{message}</p>
      ) : null}
      <BackupDialogs
        dialog={dialog}
        preview={backupPreview}
        currentCounts={currentCounts}
        preBackupError={preBackupError}
        onCancel={() => setDialog(null)}
        onContinue={continueToReplacement}
        onConfirmImport={() => void handleConfirmedImport()}
      />
    </div>
  )
}

type BackupDialogsProps = {
  dialog: 'backup' | 'replace' | null
  preview: BackupPreview | null
  currentCounts: { products: number; sales: number; users: number }
  preBackupError: string | null
  onCancel: () => void
  onContinue: () => void
  onConfirmImport: () => void
}

function BackupDialogs({
  dialog,
  preview,
  currentCounts,
  preBackupError,
  onCancel,
  onContinue,
  onConfirmImport,
}: BackupDialogsProps) {
  if (dialog === 'backup') {
    return (
      <ConfirmationDialog
        title="Copia previa"
        cancelLabel="Cancelar"
        confirmLabel="Ya guardé la copia"
        onCancel={onCancel}
        onConfirm={onContinue}
        confirmDisabled={Boolean(preBackupError)}
        secondaryAction={{ label: 'No necesito copia previa', onClick: onContinue }}
      >
        <p>Antes de reemplazar los datos, exportamos una copia del contenido actual.</p>
        {preBackupError ? <p role="alert">{preBackupError}</p> : <p>Guarda el archivo descargado o compartido para conservarlo.</p>}
      </ConfirmationDialog>
    )
  }
  if (dialog !== 'replace' || !preview) return null

  const exportedAt = new Intl.DateTimeFormat('es-BO', {
    dateStyle: 'medium', timeStyle: 'short', timeZone: 'UTC',
  }).format(new Date(preview.exportedAt))
  return (
    <ConfirmationDialog
      title="Confirmar reemplazo"
      cancelLabel="Cancelar"
      confirmLabel="Reemplazar datos"
      onCancel={onCancel}
      onConfirm={onConfirmImport}
    >
      <p>Respaldo del {exportedAt}.</p>
      <p>Productos que se restaurarán: {preview.productCount}</p>
      <p>Productos actuales que se reemplazarán: {currentCounts.products}</p>
      <p>Ventas que se restaurarán: {preview.saleCount}</p>
      <p>Ventas actuales que se reemplazarán: {currentCounts.sales}</p>
      <p>Usuarios que se restaurarán: {preview.userCount}</p>
      <p>Usuarios actuales que se reemplazarán: {currentCounts.users}</p>
    </ConfirmationDialog>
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
