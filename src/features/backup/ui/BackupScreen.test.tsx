import { afterEach, describe, expect, it, vi } from 'vitest'
import { fireEvent, render, screen } from '@testing-library/react'

import { createBackupFake } from '../fake'
import { BackupScreen } from './BackupScreen'
import type { Setting } from '../../../contracts/entities'
import type { Repository, StorageSnapshot } from '../../../contracts/storage'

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
    categories: [{ id: 'cat-1', name: 'Bebidas', expiryAlertDays: 30 }],
    products: [{
      id: 'prod-1', name: 'Bebida', categoryId: 'cat-1', priceCents: 1000, costCents: 500,
      minStock: 0, isFavorite: false, active: true,
    }],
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

function currentSnapshot(): StorageSnapshot {
  return {
    users: Array.from({ length: 4 }, (_, index) => ({
      id: `current-user-${index}`, name: `Persona ${index}`, role: 'seller' as const,
      active: true, passwordHash: 'hash',
    })),
    categories: [],
    products: Array.from({ length: 2 }, (_, index) => ({
      id: `current-product-${index}`, name: `Producto ${index}`, categoryId: 'current-category',
      priceCents: 1000, costCents: 500, minStock: 0, isFavorite: false, active: true,
    })),
    lots: [],
    stockMovements: [],
    sales: [{
      id: 'current-sale', cashSessionId: 'current-session', sellerId: 'current-user-0',
      lines: [], totalCents: 0, payment: { type: 'qr', receiptConfirmed: true },
      createdAt: '2026-01-01T00:00:00.000Z',
    }],
    cashSessions: [], cashExpenses: [], settings: [], suppliers: [], purchases: [],
    supplierPayments: [], presentations: [], combos: [], productImages: [],
  }
}

describe('BackupScreen', () => {
  afterEach(() => {
    vi.restoreAllMocks()
    Reflect.deleteProperty(navigator, 'share')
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

  it('deshabilita los botones y avisa mientras exporta', async () => {
    const backup = createBackupFake()
    let finishExport!: (blob: Blob) => void
    vi.spyOn(backup, 'exportBackup').mockImplementation(() => new Promise((resolve) => {
      finishExport = resolve
    }))
    Object.defineProperty(navigator, 'share', { configurable: true, value: vi.fn(async () => {}) })
    render(<BackupScreen backupService={backup} />)

    fireEvent.click(screen.getByRole('button', { name: /Exportar respaldo ahora/i }))

    expect(await screen.findByRole('status')).toHaveTextContent('Procesando el respaldo, no cierres la app')
    expect(screen.getByRole('button', { name: /Exportar respaldo ahora/i })).toBeDisabled()
    expect(screen.getByRole('button', { name: /Importar respaldo/i })).toBeDisabled()
    finishExport(new Blob(['{}'], { type: 'application/json' }))
    expect(await screen.findByText(/Respaldo exportado/i)).toBeInTheDocument()
  })

  it('importa un respaldo válido tras confirmar y muestra éxito', async () => {
    const backup = createBackupFake()
    const exportSpy = vi.spyOn(backup, 'exportBackup')
    const importSpy = vi.spyOn(backup, 'importBackup')
    Object.defineProperty(navigator, 'share', { configurable: true, value: vi.fn(async () => {}) })
    const onRestored = vi.fn()
    render(
      <BackupScreen
        backupService={backup}
        getCurrentSnapshot={async () => currentSnapshot()}
        onRestored={onRestored}
      />,
    )

    const input = screen.getByLabelText(/Archivo de respaldo/i)
    fireEvent.change(input, { target: { files: [makeFile(validBackupJson())] } })

    fireEvent.click(screen.getByRole('button', { name: /Importar respaldo/i }))

    expect(await screen.findByRole('alertdialog', { name: 'Copia previa' })).toBeInTheDocument()
    expect(exportSpy).toHaveBeenCalledOnce()
    expect(importSpy).not.toHaveBeenCalled()
    fireEvent.click(screen.getByRole('button', { name: 'Ya guardé la copia' }))

    const confirmation = await screen.findByRole('alertdialog', { name: 'Confirmar reemplazo' })
    expect(confirmation).toHaveTextContent('2026')
    expect(confirmation).toHaveTextContent('Productos que se restaurarán: 1')
    expect(confirmation).toHaveTextContent('Productos actuales que se reemplazarán: 2')
    expect(confirmation).toHaveTextContent('Ventas que se restaurarán: 0')
    expect(confirmation).toHaveTextContent('Ventas actuales que se reemplazarán: 1')
    expect(confirmation).toHaveTextContent('Usuarios que se restaurarán: 1')
    expect(confirmation).toHaveTextContent('Usuarios actuales que se reemplazarán: 4')
    expect(importSpy).not.toHaveBeenCalled()
    fireEvent.click(screen.getByRole('button', { name: 'Reemplazar datos' }))

    expect(await screen.findByText(/Respaldo restaurado/i)).toBeInTheDocument()
    expect(onRestored).toHaveBeenCalledWith(
      'Respaldo restaurado. Entra con tu contraseña actual. 1 usuario debe recibir una contraseña nueva del Dueño.',
    )
    expect(exportSpy.mock.invocationCallOrder[0]).toBeLessThan(importSpy.mock.invocationCallOrder[0]!)
  })

  it('no importa mientras no se confirme si la copia previa se guardó o no hace falta', async () => {
    const backup = createBackupFake()
    const spy = vi.spyOn(backup, 'importBackup')
    Object.defineProperty(navigator, 'share', { configurable: true, value: vi.fn(async () => {}) })
    render(<BackupScreen backupService={backup} getCurrentSnapshot={async () => currentSnapshot()} />)

    const input = screen.getByLabelText(/Archivo de respaldo/i)
    fireEvent.change(input, { target: { files: [makeFile(validBackupJson())] } })

    fireEvent.click(screen.getByRole('button', { name: /Importar respaldo/i }))

    expect(await screen.findByRole('alertdialog', { name: 'Copia previa' })).toBeInTheDocument()
    expect(spy).not.toHaveBeenCalled()
  })

  it('permite indicar que no hace falta una copia, pero cancelar todavía evita el reemplazo', async () => {
    const backup = createBackupFake()
    const spy = vi.spyOn(backup, 'importBackup')
    Object.defineProperty(navigator, 'share', { configurable: true, value: vi.fn(async () => {}) })
    render(<BackupScreen backupService={backup} getCurrentSnapshot={async () => currentSnapshot()} />)

    fireEvent.change(screen.getByLabelText(/Archivo de respaldo/i), {
      target: { files: [makeFile(validBackupJson())] },
    })
    fireEvent.click(screen.getByRole('button', { name: /Importar respaldo/i }))
    fireEvent.click(await screen.findByRole('button', { name: 'No necesito copia previa' }))

    expect(await screen.findByRole('alertdialog', { name: 'Confirmar reemplazo' })).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: 'Cancelar' }))
    expect(spy).not.toHaveBeenCalled()
  })

  it('rechaza un archivo que no es JSON con un mensaje claro', async () => {
    const backup = createBackupFake()
    render(<BackupScreen backupService={backup} />)

    const input = screen.getByLabelText(/Archivo de respaldo/i)
    fireEvent.change(input, { target: { files: [makeFile('no es json')] } })

    fireEvent.click(screen.getByRole('button', { name: /Importar respaldo/i }))

    expect(await screen.findByText(/no es un respaldo válido/i)).toBeInTheDocument()
  })
})
