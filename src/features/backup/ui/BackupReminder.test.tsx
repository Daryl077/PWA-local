import { describe, expect, it } from 'vitest'
import { fireEvent, render, screen } from '@testing-library/react'
import { waitFor } from '@testing-library/dom'

import { BackupReminder } from './BackupReminder'

const fakeBackupService = {
  exportBackup: async () => new Blob([JSON.stringify({})]),
}

function makeSettings(initialValue: unknown) {
  let value = initialValue
  let lastPutValue: unknown = undefined
  return {
    get: async () =>
      value === undefined ? undefined : { id: 'backup-last-reminder', value },
    list: async () => [],
    put: async (item: { id: string; value: unknown }) => {
      value = item.value
      lastPutValue = item.value
    },
    delete: async () => {},
    lastPutValue: () => lastPutValue,
  }
}

const T0 = Date.parse('2026-01-01T10:00:00Z')
const T_PLUS_25_HOURS = T0 + 25 * 60 * 60 * 1000

describe('BackupReminder', () => {
  it('no muestra el recordatorio si ya se mostró hace menos de 24 h', () => {
    render(
      <BackupReminder
        settings={makeSettings(new Date(T0).toISOString())}
        backupService={fakeBackupService}
        now={() => T0}
      />,
    )

    expect(screen.queryByText(/exportar respaldo ahora/i)).not.toBeInTheDocument()
  })

  it('muestra el recordatorio si pasaron más de 24 h desde el último', async () => {
    render(
      <BackupReminder
        settings={makeSettings(new Date(T0).toISOString())}
        backupService={fakeBackupService}
        now={() => T_PLUS_25_HOURS}
      />,
    )

    await expect(screen.findByText(/exportar respaldo ahora/i)).resolves.toBeInTheDocument()
  })

  it('muestra el recordatorio si nunca se ha mostrado', async () => {
    render(
      <BackupReminder
        settings={makeSettings(undefined)}
        backupService={fakeBackupService}
        now={() => T0}
      />,
    )

    await expect(screen.findByText(/exportar respaldo ahora/i)).resolves.toBeInTheDocument()
  })

  it('al exportar guarda la hora del recordatorio y lo oculta', async () => {
    const settings = makeSettings(undefined)
    render(
      <BackupReminder
        settings={settings}
        backupService={fakeBackupService}
        now={() => T0}
      />,
    )

    await expect(screen.findByText(/exportar respaldo ahora/i)).resolves.toBeInTheDocument()

    fireEvent.click(screen.getByRole('button', { name: /Exportar respaldo ahora/i }))

    await waitFor(() => expect(settings.lastPutValue()).toBe(new Date(T0).toISOString()))

    expect(screen.queryByText(/exportar respaldo ahora/i)).not.toBeInTheDocument()
  })
})
