import { afterEach, describe, expect, it, vi } from 'vitest'
import { fireEvent, render, screen } from '@testing-library/react'

import { createBackupFake } from '../fake'
import { BackupScreen } from './BackupScreen'
import type { Setting } from '../../../contracts/entities'
import type { Repository } from '../../../contracts/storage'

function createSettingsRepository(): Repository<Setting> & { snapshot: () => Setting[] } {
  const settings = new Map<string, Setting>()
  return {
    get: async (id) => settings.get(id),
    list: async () => [...settings.values()],
    put: async (setting) => {
      settings.set(setting.id, setting)
    },
    delete: async (id) => {
      settings.delete(id)
    },
    snapshot: () => [...settings.values()],
  }
}

function makeFile(contents: string): File {
  return new File([contents], 'respaldo.json', { type: 'application/json' })
}

function validBackupJson(): string {
  return JSON.stringify({
    exportedAt: '2026-01-01T00:00:00.000Z',
    version: 1,
    users: [{ id: 'u1', name: 'Ana', role: 'owner', active: true }],
    categories: [],
    products: [],
    lots: [],
    stockMovements: [],
    sales: [],
    cashSessions: [],
    cashExpenses: [],
    settings: [],
    suppliers: [],
    purchases: [],
    supplierPayments: [],
  })
}

describe('BackupScreen', () => {
  afterEach(() => {
    vi.restoreAllMocks()
  })

  it('muestra las secciones de exportar e importar', () => {
    render(<BackupScreen backupService={createBackupFake()} />)

    expect(screen.getByRole('heading', { name: /Exportar respaldo/i })).toBeInTheDocument()
    expect(screen.getByRole('heading', { name: /Importar respaldo/i })).toBeInTheDocument()
  })

  it('permite configurar el bloqueo automático, incluso desactivarlo con cero (RF-SEG-07)', async () => {
    const settings = createSettingsRepository()
    const onAutoLockMinutesChange = vi.fn()
    render(
      <BackupScreen
        backupService={createBackupFake()}
        settings={settings}
        onAutoLockMinutesChange={onAutoLockMinutesChange}
      />,
    )

    const input = await screen.findByLabelText('Bloqueo automático (minutos)')
    expect(input).toHaveValue(5)
    fireEvent.change(input, { target: { value: '0' } })
    fireEvent.click(screen.getByRole('button', { name: 'Guardar seguridad' }))

    expect(await screen.findByText('Ajuste de seguridad guardado.')).toBeInTheDocument()
    expect((await settings.get('auto-lock-minutes'))?.value).toBe(0)
    expect(onAutoLockMinutesChange).toHaveBeenCalledWith(0)
  })

  it('desactiva el botón de importar hasta elegir un archivo', () => {
    render(<BackupScreen backupService={createBackupFake()} />)

    const button = screen.getByRole('button', { name: /Importar respaldo/i })
    expect(button).toBeDisabled()
  })

  it('exporta el respaldo y muestra un mensaje de éxito', async () => {
    const backup = createBackupFake()
    render(<BackupScreen backupService={backup} />)

    fireEvent.click(screen.getByRole('button', { name: /Exportar respaldo ahora/i }))

    expect(await screen.findByText(/Respaldo exportado/i)).toBeInTheDocument()
  })

  it('importa un respaldo válido tras confirmar y muestra éxito', async () => {
    const backup = createBackupFake()
    vi.spyOn(window, 'confirm').mockReturnValue(true)
    const onRestored = vi.fn()
    render(<BackupScreen backupService={backup} onRestored={onRestored} />)

    const input = screen.getByLabelText(/Archivo de respaldo/i)
    fireEvent.change(input, { target: { files: [makeFile(validBackupJson())] } })

    fireEvent.click(screen.getByRole('button', { name: /Importar respaldo/i }))

    expect(await screen.findByText(/Respaldo restaurado/i)).toBeInTheDocument()
    expect(onRestored).toHaveBeenCalledWith(
      'Respaldo restaurado. Entra con tu contraseña actual. 1 usuario debe recibir una contraseña nueva del Dueño.',
    )
  })

  it('no importa si la persona cancela la confirmación', async () => {
    const backup = createBackupFake()
    const spy = vi.spyOn(backup, 'importBackup')
    vi.spyOn(window, 'confirm').mockReturnValue(false)
    render(<BackupScreen backupService={backup} />)

    const input = screen.getByLabelText(/Archivo de respaldo/i)
    fireEvent.change(input, { target: { files: [makeFile(validBackupJson())] } })

    fireEvent.click(screen.getByRole('button', { name: /Importar respaldo/i }))

    expect(spy).not.toHaveBeenCalled()
  })

  it('rechaza un archivo que no es JSON con un mensaje claro', async () => {
    const backup = createBackupFake()
    vi.spyOn(window, 'confirm').mockReturnValue(true)
    render(<BackupScreen backupService={backup} />)

    const input = screen.getByLabelText(/Archivo de respaldo/i)
    fireEvent.change(input, { target: { files: [makeFile('no es json')] } })

    fireEvent.click(screen.getByRole('button', { name: /Importar respaldo/i }))

    expect(await screen.findByText(/no es un respaldo válido/i)).toBeInTheDocument()
  })
})
