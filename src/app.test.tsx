// @vitest-environment jsdom
// jsdom no trae crypto.subtle; se usa el Web Crypto de Node para PBKDF2.
import 'fake-indexeddb/auto'
import { webcrypto } from 'node:crypto'
import { act, fireEvent, render, screen, within } from '@testing-library/react'
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'

import { AppRoot } from './app-root'
import type { Role } from './contracts/entities'
import { AuthServiceImpl, hashPassword } from './features/auth'
import { StorageImpl } from './storage/storage'

beforeAll(() => {
  vi.stubGlobal('crypto', webcrypto)
})

let storage: StorageImpl

beforeEach(async () => {
  window.location.hash = ''
  storage = new StorageImpl()
  await storage.db.open()
  await storage.db.users.clear()
  await storage.db.categories.clear()
  await storage.db.products.clear()
  await storage.db.settings.clear()
})

afterEach(() => {
  vi.useRealTimers()
  storage.db.close()
})

async function seedUser(name: string, role: Role, password: string) {
  await storage.repositories.users.put({
    id: globalThis.crypto.randomUUID(),
    name,
    role,
    active: true,
    passwordHash: await hashPassword(password),
  })
}

async function seedProduct() {
  await storage.repositories.categories.put({
    id: 'category-1',
    name: 'Cervezas',
    expiryAlertDays: 30,
  })
  await storage.repositories.products.put({
    id: 'product-1',
    name: 'Cerveza Paceña',
    categoryId: 'category-1',
    priceCents: 700,
    costCents: 400,
    minStock: 1,
    isFavorite: true,
    active: true,
  })
}

function renderApp() {
  return render(<AppRoot storage={storage} auth={new AuthServiceImpl(storage)} />)
}

function submitLogin(name: string, password: string) {
  fireEvent.change(screen.getByLabelText('Nombre'), { target: { value: name } })
  fireEvent.change(screen.getByLabelText('Contraseña'), { target: { value: password } })
  fireEvent.click(screen.getByRole('button', { name: 'Entrar' }))
}

describe('flujo de autenticación y navegación de la app', () => {
  it('recorre primer uso, login, bloqueo, desbloqueo y cierre de sesión (RF-SEG-01, RNF-PLA-09)', async () => {
    renderApp()

    expect(await screen.findByRole('heading', { name: 'Primer uso' })).toBeInTheDocument()
    fireEvent.change(screen.getByLabelText('Tu nombre'), { target: { value: 'Ana' } })
    fireEvent.change(screen.getByLabelText('Contraseña'), { target: { value: 'clave-segura' } })
    fireEvent.click(screen.getByRole('button', { name: 'Crear Dueño' }))

    expect(await screen.findByRole('heading', { name: 'Iniciar sesión' }, { timeout: 10_000 })).toBeInTheDocument()
    submitLogin('Ana', 'clave-segura')

    expect(await screen.findByRole('heading', { name: 'Vender' }, { timeout: 10_000 })).toBeInTheDocument()
    expect(screen.getByText(/Ana · Dueño/)).toBeInTheDocument()

    fireEvent.click(screen.getByRole('button', { name: 'Bloquear' }))
    expect(screen.getByRole('dialog', { name: 'Pantalla bloqueada' })).toBeInTheDocument()
    expect(screen.queryByRole('heading', { name: 'Vender' })).not.toBeInTheDocument()

    fireEvent.change(screen.getByLabelText('Contraseña'), { target: { value: 'incorrecta' } })
    fireEvent.click(screen.getByRole('button', { name: 'Desbloquear' }))
    expect(
      await screen.findByRole('alert', {}, { timeout: 10_000 }),
    ).toHaveTextContent('La contraseña no es correcta.')

    fireEvent.change(screen.getByLabelText('Contraseña'), { target: { value: 'clave-segura' } })
    fireEvent.click(screen.getByRole('button', { name: 'Desbloquear' }))

    expect(await screen.findByRole('heading', { name: 'Vender' }, { timeout: 10_000 })).toBeInTheDocument()
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()

    fireEvent.click(screen.getByRole('button', { name: 'Cerrar sesión' }))

    expect(await screen.findByRole('heading', { name: 'Iniciar sesión' }, { timeout: 10_000 })).toBeInTheDocument()
  }, 30_000)

  it('el Vendedor entra pero no ve Respaldo ni acciones del Dueño (RF-SEG-02)', async () => {
    await seedUser('Ana', 'owner', 'clave-segura')
    await seedUser('Beto', 'seller', 'clave-vendedor')
    renderApp()

    await screen.findByRole('heading', { name: 'Iniciar sesión' }, { timeout: 10_000 })
    expect(screen.queryByRole('heading', { name: 'Recuperar acceso' })).not.toBeInTheDocument()
    submitLogin('Beto', 'clave-vendedor')

    expect(await screen.findByRole('heading', { name: 'Vender' }, { timeout: 10_000 })).toBeInTheDocument()
    expect(screen.getByText(/Beto · Vendedor/)).toBeInTheDocument()
    expect(screen.queryAllByRole('link', { name: 'Respaldo' })).toHaveLength(0)
    expect(screen.getAllByRole('link', { name: 'Vender' }).length).toBeGreaterThan(0)
  }, 30_000)

  it('cambia la contraseña propia desde Mi cuenta y la anterior deja de servir (RF-SEG-06)', async () => {
    await seedUser('Ana', 'owner', 'clave-segura')
    renderApp()

    await screen.findByRole('heading', { name: 'Iniciar sesión' }, { timeout: 10_000 })
    submitLogin('Ana', 'clave-segura')
    await screen.findByRole('heading', { name: 'Vender' }, { timeout: 10_000 })

    fireEvent.click(screen.getByRole('button', { name: 'Mi cuenta' }))
    fireEvent.change(screen.getByLabelText('Contraseña actual'), {
      target: { value: 'clave-segura' },
    })
    fireEvent.change(screen.getByLabelText('Nueva contraseña'), {
      target: { value: 'clave-nueva' },
    })
    fireEvent.click(screen.getByRole('button', { name: 'Guardar contraseña' }))
    expect(
      await within(screen.getByRole('dialog')).findByRole(
        'status',
        {},
        { timeout: 10_000 },
      ),
    ).toHaveTextContent('Contraseña actualizada.')

    fireEvent.click(screen.getByRole('button', { name: 'Cerrar' }))
    fireEvent.click(screen.getByRole('button', { name: 'Cerrar sesión' }))
    await screen.findByRole('heading', { name: 'Iniciar sesión' }, { timeout: 10_000 })

    submitLogin('Ana', 'clave-segura')
    expect(
      await screen.findByRole('alert', {}, { timeout: 10_000 }),
    ).toHaveTextContent('El nombre o la contraseña')
    submitLogin('Ana', 'clave-nueva')
    expect(await screen.findByRole('heading', { name: 'Vender' }, { timeout: 10_000 })).toBeInTheDocument()
  }, 30_000)

  it('bloquea tras cinco minutos, reinicia con actividad y conserva el ticket (RF-SEG-07)', async () => {
    await seedUser('Ana', 'owner', 'clave-segura')
    await seedProduct()
    renderApp()

    await screen.findByRole('heading', { name: 'Iniciar sesión' }, { timeout: 10_000 })
    submitLogin('Ana', 'clave-segura')
    await screen.findByRole('heading', { name: 'Vender' }, { timeout: 10_000 })
    fireEvent.click(await screen.findByRole('button', { name: 'Agregar Cerveza Paceña' }))
    expect(await screen.findByLabelText('Cantidad de Cerveza Paceña')).toHaveTextContent('1')

    vi.useFakeTimers()
    fireEvent.pointerMove(window)
    await act(async () => {
      await vi.advanceTimersByTimeAsync(4 * 60 * 1000)
    })
    fireEvent.keyDown(window, { key: 'Shift' })
    await act(async () => {
      await vi.advanceTimersByTimeAsync(4 * 60 * 1000 + 59_000)
    })
    expect(screen.queryByRole('dialog', { name: 'Pantalla bloqueada' })).not.toBeInTheDocument()

    await act(async () => {
      await vi.advanceTimersByTimeAsync(1_000)
    })
    expect(screen.getByRole('dialog', { name: 'Pantalla bloqueada' })).toBeInTheDocument()
    expect(document.querySelector('[inert]')).toHaveAttribute('hidden')

    vi.useRealTimers()
    fireEvent.change(screen.getByLabelText('Contraseña'), { target: { value: 'clave-segura' } })
    fireEvent.click(screen.getByRole('button', { name: 'Desbloquear' }))
    await screen.findByRole('heading', { name: 'Vender' }, { timeout: 10_000 })
    expect(await screen.findByLabelText('Cantidad de Cerveza Paceña', {}, { timeout: 10_000 })).toHaveTextContent('1')
  }, 30_000)

  it('desactiva el bloqueo automático cuando el Dueño guarda cero (RF-SEG-07)', async () => {
    await storage.repositories.settings.put({ id: 'auto-lock-minutes', value: 0 })
    await seedUser('Ana', 'owner', 'clave-segura')
    renderApp()

    await screen.findByRole('heading', { name: 'Iniciar sesión' }, { timeout: 10_000 })
    submitLogin('Ana', 'clave-segura')
    await screen.findByRole('heading', { name: 'Vender' }, { timeout: 10_000 })

    vi.useFakeTimers()
    fireEvent.pointerMove(window)
    await act(async () => {
      await vi.advanceTimersByTimeAsync(10 * 60 * 1000)
    })

    expect(screen.queryByRole('dialog', { name: 'Pantalla bloqueada' })).not.toBeInTheDocument()
  }, 30_000)

  it('recupera el acceso si el Dueño se quedó sin contraseña válida (P1-05)', async () => {
    await storage.repositories.users.put({
      id: globalThis.crypto.randomUUID(),
      name: 'Ana',
      role: 'owner',
      active: true,
      passwordHash: '',
    })
    renderApp()

    expect(await screen.findByRole('heading', { name: 'Recuperar acceso' })).toBeInTheDocument()
    expect(screen.queryByRole('heading', { name: 'Iniciar sesión' })).not.toBeInTheDocument()

    fireEvent.change(screen.getByLabelText('Nueva contraseña'), {
      target: { value: 'clave-nueva' },
    })
    fireEvent.change(screen.getByLabelText('Repite la contraseña'), {
      target: { value: 'clave-nueva' },
    })
    fireEvent.click(screen.getByRole('button', { name: 'Guardar contraseña' }))

    expect(
      await screen.findByRole('heading', { name: 'Iniciar sesión' }, { timeout: 10_000 }),
    ).toBeInTheDocument()
    submitLogin('Ana', 'clave-nueva')

    expect(
      await screen.findByRole('heading', { name: 'Vender' }, { timeout: 10_000 }),
    ).toBeInTheDocument()
  }, 30_000)

  it('navega por hash manteniendo un solo main y un solo h1 en cada pantalla', async () => {
    await seedUser('Ana', 'owner', 'clave-segura')
    renderApp()

    await screen.findByRole('heading', { name: 'Iniciar sesión' }, { timeout: 10_000 })
    submitLogin('Ana', 'clave-segura')

    // Pantalla inicial: Vender (SalesScreen)
    expect(await screen.findByRole('heading', { name: 'Vender' }, { timeout: 10_000 })).toBeInTheDocument()
    expect(screen.getAllByRole('main')).toHaveLength(1)
    expect(screen.getAllByRole('heading', { level: 1 })).toHaveLength(1)
    expect(screen.getByRole('heading', { name: 'Productos' })).toBeInTheDocument()

    // Navega a Inventario (#/inventario)
    const inventarioLinks = screen.getAllByRole('link', { name: 'Inventario' })
    fireEvent.click(inventarioLinks[0]!)

    expect(await screen.findByRole('heading', { name: 'Productos' })).toBeInTheDocument()
    fireEvent.click(screen.getByRole('tab', { name: 'Lotes' }))

    expect(await screen.findByRole('heading', { name: 'Lotes y mercadería' })).toBeInTheDocument()
    expect(screen.getAllByRole('main')).toHaveLength(1)
    expect(screen.getAllByRole('heading', { level: 1 })).toHaveLength(1)
    expect(screen.getByText('No hay productos activos para consultar.')).toBeInTheDocument()

    // Navega a Caja (#/caja)
    const cajaLinks = screen.getAllByRole('link', { name: 'Caja' })
    fireEvent.click(cajaLinks[0]!)

    expect(await screen.findByRole('heading', { name: 'Caja' })).toBeInTheDocument()
    expect(screen.getAllByRole('main')).toHaveLength(1)
    expect(screen.getAllByRole('heading', { level: 1 })).toHaveLength(1)
    expect(screen.getByRole('heading', { name: 'Caja cerrada' })).toBeInTheDocument()

    // Navega a Respaldo (#/respaldo)
    const respaldoLinks = screen.getAllByRole('link', { name: 'Respaldo' })
    fireEvent.click(respaldoLinks[0]!)

    expect(await screen.findByRole('heading', { name: 'Respaldo' })).toBeInTheDocument()
    expect(screen.getAllByRole('main')).toHaveLength(1)
    expect(screen.getAllByRole('heading', { level: 1 })).toHaveLength(1)
  }, 30_000)
})
