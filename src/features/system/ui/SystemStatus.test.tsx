import { afterEach, describe, expect, it, vi } from 'vitest'
import { render, screen } from '@testing-library/react'
import SystemStatus from './SystemStatus'

function stubStorage(options: { persisted: boolean; quota: number }) {
  vi.stubGlobal('navigator', {
    storage: {
      persisted: vi.fn().mockResolvedValue(options.persisted),
      estimate: vi.fn().mockResolvedValue({
        usage: options.quota * 0.1,
        quota: options.quota,
      }),
    },
  } as unknown as Navigator)
}

describe('SystemStatus', () => {
  afterEach(() => {
    vi.unstubAllGlobals()
  })

  it('muestra el estado cuando el almacenamiento es persistente', async () => {
    stubStorage({ persisted: true, quota: 100 * 1024 * 1024 })

    render(<SystemStatus />)

    expect(await screen.findByText(/Almacenamiento persistente:/i)).toBeInTheDocument()
    expect(screen.getByText('Sí')).toBeInTheDocument()
    expect(screen.getByText(/Espacio usado:/i)).toBeInTheDocument()
    expect(screen.getByText(/10 MB/i)).toBeInTheDocument()
  })

  it('muestra motor SQLite y versión de esquema', async () => {
    stubStorage({ persisted: true, quota: 100 * 1024 * 1024 })
    render(<SystemStatus schemaVersion={2} />)

    expect(await screen.findByText('SQLite')).toBeInTheDocument()
    expect(screen.getByText(/user_version/i)).toBeInTheDocument()
    expect(screen.getByText('2')).toBeInTheDocument()
  })

  it('muestra el estado cuando el almacenamiento NO es persistente', async () => {
    stubStorage({ persisted: false, quota: 100 * 1024 * 1024 })

    render(<SystemStatus />)

    expect(await screen.findByText(/Almacenamiento persistente:/i)).toBeInTheDocument()
    expect(screen.getByText('No')).toBeInTheDocument()
    expect(screen.getByText(/Espacio usado:/i)).toBeInTheDocument()
    expect(screen.getByText(/10 MB/i)).toBeInTheDocument()
  })

  it('muestra un estado vacío si el navegador no tiene API de almacenamiento', async () => {
    vi.stubGlobal('navigator', {} as Navigator)

    render(<SystemStatus />)

    expect(await screen.findByText(/Almacenamiento persistente:/i)).toBeInTheDocument()
    expect(screen.getByText('No')).toBeInTheDocument()
    expect(screen.getByText(/Espacio usado:/i)).toBeInTheDocument()
    expect(screen.getAllByText('0 Bytes')).toHaveLength(2)
  })
})
