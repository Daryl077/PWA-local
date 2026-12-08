import { useEffect, useState } from 'react'

import type { Repository } from '../../../contracts/storage'
import type { Setting } from '../../../contracts/entities'
import type { BackupService } from '../../../contracts/services'

const LAST_REMINDER_SETTING_ID = 'backup-last-reminder'
const MILLISECONDS_24_HOURS = 24 * 60 * 60 * 1000
const EXPORT_FILE_NAME = 'respaldo-licoreria.json'

export type BackupReminderProps = {
  settings: Repository<Setting>
  backupService: Pick<BackupService, 'exportBackup'>
  now?: () => number
}

export function BackupReminder({ settings, backupService, now = Date.now }: BackupReminderProps) {
  const [show, setShow] = useState<boolean>(false)

  useEffect(() => {
    let active = true
    void (async () => {
      const setting = await settings.get(LAST_REMINDER_SETTING_ID)
      const lastTime =
        setting?.value !== undefined ? new Date(String(setting.value)).getTime() : 0
      if (active) setShow(now() - lastTime >= MILLISECONDS_24_HOURS)
    })()
    return () => {
      active = false
    }
  }, [settings, now])

  async function handleExport() {
    try {
      const blob = await backupService.exportBackup()
      downloadBackup(blob)
      await settings.put({
        id: LAST_REMINDER_SETTING_ID,
        value: new Date(now()).toISOString(),
      })
      setShow(false)
    } catch {
      // Si falla la exportación, se vuelve a intentar el siguiente día.
    }
  }

  async function handleDismiss() {
    await settings.put({
      id: LAST_REMINDER_SETTING_ID,
      value: new Date(now()).toISOString(),
    })
    setShow(false)
  }

  if (!show) return null

  return (
    <div className="rounded-lg bg-amber-50 p-4 border border-amber-200">
      <p className="mb-3 text-sm text-amber-800">
        Te recomendamos exportar una copia de seguridad de tus datos para no perder información si el dispositivo se daña o se borra.
      </p>
      <div className="flex flex-wrap gap-2">
        <button
          onClick={handleExport}
          className="min-h-11 rounded-lg bg-amber-600 px-4 font-medium text-white hover:bg-amber-700 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-amber-600"
        >
          Exportar respaldo ahora
        </button>
        <button
          onClick={handleDismiss}
          className="min-h-11 rounded-lg border border-stone-300 px-4 font-medium text-stone-800 hover:bg-stone-100 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-amber-600"
        >
          Recordar mañana
        </button>
      </div>
    </div>
  )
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
