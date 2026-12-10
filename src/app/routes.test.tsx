// @vitest-environment jsdom
import { render, screen, waitFor } from '@testing-library/react'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'

import type { Role, UserInfo } from '../contracts/entities'
import type { Action, AuthService } from '../contracts/services'
import { can as roleCan } from '../features/auth'
import { createTestSqliteStorage } from '../storage/sqlite/testing'
import type { SqliteStorage } from '../storage/sqlite/sqlite-storage'
import { BackupRoute } from './BackupRoute'
import { defaultRoutes } from './routes'
import { createAppServices } from './services'
import type { RouteContext } from './types'

const TODAY = '2026-12-06'

const expectedRoutes = [
  {
    path: '#/vender',
    label: 'Vender',
    title: 'Punto de venta',
    action: 'sell',
    group: 'primary',
  },
  { path: '#/caja', label: 'Caja', title: 'Caja', action: 'open_own_cash', group: 'primary' },
  {
    path: '#/inventario',
    label: 'Inventario',
    title: 'Inventario',
    action: 'view_stock',
    group: 'primary',
  },
  {
    path: '#/compras',
    label: 'Compras',
    title: 'Compras',
    action: 'manage_purchases',
    group: 'admin',
  },
  {
    path: '#/reportes',
    label: 'Reportes',
    title: 'Reportes',
    action: 'view_reports',
    group: 'admin',
  },
  {
    path: '#/vendedores',
    label: 'Vendedores',
    title: 'Vendedores',
    action: 'manage_sellers',
    group: 'admin',
  },
  {
    path: '#/respaldo',
    label: 'Respaldo',
    title: 'Respaldo',
    action: 'make_backup',
    group: 'admin',
  },
] as const

let storage: SqliteStorage

beforeAll(async () => {
  storage = await createTestSqliteStorage()
})

afterAll(async () => {
  await storage.close()
})

function createAuth(user: UserInfo): AuthService {
  const success = { ok: true as const, value: user }

  return {
    currentUser: () => user,
    login: async () => success,
    logout: () => {},
    lock: () => {},
    can: (action: Action) => roleCan(user.role, action),
    createSeller: async () => success,
    setSellerActive: async () => success,
    resetSellerPassword: async () => ({ ok: false, error: { code: '', what: '', why: '', how: '' } }),
    changeOwnPassword: async () => ({ ok: false, error: { code: '', what: '', why: '', how: '' } }),
    listSellers: async () => [],
  }
}

function createContext(role: Role): RouteContext {
  const user: UserInfo = {
    id: `${role}-1`,
    name: role === 'owner' ? 'Ana' : 'Beto',
    role,
    active: true,
  }
  const auth = createAuth(user)

  return {
    user,
    can: (action) => roleCan(role, action),
    auth,
    services: createAppServices(storage, auth),
    today: TODAY,
  }
}

describe('tabla de rutas (T-024)', () => {
  it('define las 7 rutas reales con su permiso y grupo', () => {
    expect(defaultRoutes).toHaveLength(7)
    expect(
      defaultRoutes.map(({ path, label, title, action, group }) => ({
        path,
        label,
        title,
        action,
        group,
      })),
    ).toEqual(expectedRoutes)
    expect(defaultRoutes.every((route) => typeof route.render === 'function')).toBe(true)
  })

  it('muestra las 7 rutas al Dueño y solo 3 al Vendedor (RF-SEG-02)', () => {
    const ownerPaths = defaultRoutes
      .filter((route) => roleCan('owner', route.action))
      .map((route) => route.path)
    const sellerPaths = defaultRoutes
      .filter((route) => roleCan('seller', route.action))
      .map((route) => route.path)

    expect(ownerPaths).toEqual(expectedRoutes.map((route) => route.path))
    expect(sellerPaths).toEqual(['#/vender', '#/caja', '#/inventario'])
  })
})

describe('renderizado de las rutas', () => {
  it.each(defaultRoutes)('renderiza $path con un solo h1', async (route) => {
    const element = route.render?.(createContext('owner'))

    expect(element).toBeTruthy()
    render(<>{element}</>)

    await waitFor(() => {
      expect(screen.getAllByRole('heading', { level: 1 })).toHaveLength(1)
    })
  })
})

describe('BackupRoute (RNF-PLA-06, RF-SEG-02)', () => {
  it('bloquea el respaldo a un Vendedor', () => {
    render(<BackupRoute {...createContext('seller')} />)

    expect(screen.queryByRole('heading', { name: 'Respaldo' })).not.toBeInTheDocument()
    expect(screen.getByRole('status')).toHaveTextContent(
      'No tienes permiso para ver esta pantalla.',
    )
  })

  it('muestra un estado seguro si todavía faltan los servicios', () => {
    const ctx = createContext('owner')

    render(<BackupRoute user={ctx.user} can={ctx.can} />)

    expect(screen.getByRole('heading', { name: 'Respaldo' })).toBeInTheDocument()
    expect(screen.getByRole('status')).toHaveTextContent('El respaldo todavía no está disponible.')
  })
})
