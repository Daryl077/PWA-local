import { beforeEach, describe, expect, it, vi } from 'vitest'
import { fireEvent, render, screen, waitFor } from '@testing-library/react'

import type { AppError, Result } from '../../../contracts/common'
import type { UserInfo } from '../../../contracts/entities'
import type { Action, AuthService } from '../../../contracts/services'
import { passwordInputSchema, sellerInputSchema } from '../domain/seller-input'
import { SellersScreen } from './SellersScreen'

const owner: UserInfo = { id: 'owner-1', name: 'Ana', role: 'owner', active: true }
const sellerCarla: UserInfo = { id: 'seller-1', name: 'Carla', role: 'seller', active: true }
const sellerBeto: UserInfo = { id: 'seller-2', name: 'Beto', role: 'seller', active: false }

const notAuthorized: AppError = {
  code: 'NOT_AUTHORIZED',
  what: 'Solo el Dueño puede gestionar vendedores.',
  why: 'La sesión actual no es del Dueño.',
  how: 'Inicia sesión con la cuenta del Dueño.',
}

const invalidCredentials: AppError = {
  code: 'INVALID_CREDENTIALS',
  what: 'No se pudo iniciar sesión.',
  why: 'El nombre o la contraseña no son correctos, o la cuenta está desactivada.',
  how: 'Revisa tus datos e inténtalo otra vez.',
}

type FakeAuthOptions = {
  role: UserInfo['role']
  sellers?: UserInfo[]
}

function createFakeAuth({ role, sellers = [] }: FakeAuthOptions): AuthService {
  let sellerList = sellers.map((seller) => ({ ...seller }))
  const passwords = new Map<string, string>()

  for (const seller of sellerList) {
    passwords.set(seller.name.toLowerCase(), 'clave-vendedor')
  }

  const current: UserInfo =
    role === 'owner'
      ? owner
      : { id: 'seller-session', name: 'Luis', role: 'seller', active: true }

  return {
    currentUser: () => ({ ...current }),
    login: async (name, password) => {
      const normalized = name.trim().toLowerCase()
      const match = sellerList.find((seller) => seller.name.trim().toLowerCase() === normalized)
      if (!match?.active || passwords.get(normalized) !== password) {
        return { ok: false, error: invalidCredentials }
      }
      return { ok: true, value: { ...match } }
    },
    logout: () => {},
    lock: () => {},
    can: (action: Action) =>
      action === 'change_own_password' || (role === 'owner' && action === 'manage_sellers'),
    createSeller: async (name, password) => {
      if (role !== 'owner') return { ok: false, error: notAuthorized }

      const parsed = sellerInputSchema.safeParse({ name, password })
      if (!parsed.success) {
        return {
          ok: false,
          error: {
            code: 'INVALID_SELLER_INPUT',
            what: 'No se pudo crear el vendedor.',
            why: parsed.error.issues[0]?.message ?? 'Datos inválidos.',
            how: 'Revisa el nombre y la contraseña, y vuelve a intentarlo.',
          },
        }
      }

      const created: UserInfo = {
        id: crypto.randomUUID(),
        name: parsed.data.name,
        role: 'seller',
        active: true,
      }
      sellerList = [...sellerList, created]
      passwords.set(created.name.toLowerCase(), parsed.data.password)
      return { ok: true, value: created }
    },
    setSellerActive: async (id, active) => {
      if (role !== 'owner') return { ok: false, error: notAuthorized }
      const index = sellerList.findIndex((seller) => seller.id === id)
      if (index < 0) {
        return {
          ok: false,
          error: {
            code: 'SELLER_NOT_FOUND',
            what: 'No se encontró al vendedor.',
            why: 'La cuenta ya no existe.',
            how: 'Actualiza la lista y vuelve a intentarlo.',
          },
        }
      }
      const updated = { ...sellerList[index]!, active }
      sellerList = sellerList.map((seller, i) => (i === index ? updated : seller))
      return { ok: true, value: updated }
    },
    resetSellerPassword: async (id, newPassword) => {
      if (role !== 'owner') return { ok: false, error: notAuthorized }
      const parsed = passwordInputSchema.safeParse(newPassword)
      const seller = sellerList.find((item) => item.id === id)
      if (!seller || !parsed.success) return { ok: false, error: notAuthorized }
      passwords.set(seller.name.toLowerCase(), parsed.data)
      return { ok: true, value: undefined }
    },
    changeOwnPassword: async () => ({ ok: true, value: undefined }),
    listSellers: async () => (role === 'owner' ? sellerList.map((seller) => ({ ...seller })) : []),
  }
}

function fillCreateForm(name: string, password: string) {
  fireEvent.change(screen.getByLabelText('Nombre'), { target: { value: name } })
  fireEvent.change(screen.getByLabelText('Contraseña'), { target: { value: password } })
  fireEvent.click(screen.getByRole('button', { name: 'Crear vendedor' }))
}

describe('SellersScreen', () => {
  let ownerAuth: AuthService

  beforeEach(() => {
    ownerAuth = createFakeAuth({ role: 'owner', sellers: [sellerCarla, sellerBeto] })
  })

  it('lista los vendedores existentes para el Dueño (RF-SEG-03)', async () => {
    render(<SellersScreen auth={ownerAuth} />)

    expect(await screen.findByText('Carla')).toBeInTheDocument()
    expect(screen.getByLabelText('Nombre')).toHaveClass('bg-white')
    expect(screen.getByText('Beto')).toBeInTheDocument()
    expect(screen.getByText('Activo')).toBeInTheDocument()
    expect(screen.getByText('Inactivo')).toBeInTheDocument()
  })

  it('crea un vendedor válido y lo muestra en la lista (RF-SEG-03)', async () => {
    render(<SellersScreen auth={ownerAuth} />)

    await screen.findByText('Carla')
    fillCreateForm('Diego', 'clave-segura')

    expect(await screen.findByText('Diego')).toBeInTheDocument()
  })

  it('muestra error de validación Zod si el nombre es demasiado corto', async () => {
    render(<SellersScreen auth={ownerAuth} />)

    await screen.findByText('Carla')
    fillCreateForm('A', 'clave-segura')

    expect(await screen.findByRole('alert')).toHaveTextContent(
      'El nombre debe tener al menos 2 caracteres.',
    )
    expect(screen.queryByText(/^A$/)).not.toBeInTheDocument()
  })

  it('muestra error de validación Zod si la contraseña es demasiado corta', async () => {
    render(<SellersScreen auth={ownerAuth} />)

    await screen.findByText('Carla')
    fillCreateForm('Diego', 'corta')

    expect(await screen.findByRole('alert')).toHaveTextContent(
      'La contraseña debe tener al menos 8 caracteres.',
    )
    expect(screen.queryByText('Diego')).not.toBeInTheDocument()
  })

  it('desactiva un vendedor y luego no puede iniciar sesión (RF-SEG-03)', async () => {
    render(<SellersScreen auth={ownerAuth} />)

    await screen.findByText('Carla')
    fireEvent.click(screen.getByRole('button', { name: 'Desactivar Carla' }))

    await waitFor(() => {
      expect(screen.getByRole('button', { name: 'Activar Carla' })).toBeInTheDocument()
    })

    const loginResult = await ownerAuth.login('Carla', 'clave-vendedor')
    expect(loginResult.ok).toBe(false)
    if (!loginResult.ok) expect(loginResult.error.code).toBe('INVALID_CREDENTIALS')
  })

  it('activa un vendedor inactivo (RF-SEG-03)', async () => {
    render(<SellersScreen auth={ownerAuth} />)

    await screen.findByText('Beto')
    fireEvent.click(screen.getByRole('button', { name: 'Activar Beto' }))

    await waitFor(() => {
      expect(screen.getByRole('button', { name: 'Desactivar Beto' })).toBeInTheDocument()
    })
  })

  it('el Dueño restablece la contraseña del Vendedor y rechaza la anterior (RF-SEG-06)', async () => {
    render(<SellersScreen auth={ownerAuth} />)

    await screen.findByText('Carla')
    fireEvent.click(screen.getByRole('button', { name: 'Restablecer contraseña de Carla' }))
    fireEvent.change(screen.getByLabelText('Nueva contraseña para Carla'), {
      target: { value: 'clave-nueva' },
    })
    fireEvent.click(screen.getByRole('button', { name: 'Guardar contraseña de Carla' }))

    expect(await screen.findByRole('status')).toHaveTextContent('Contraseña actualizada.')
    expect((await ownerAuth.login('Carla', 'clave-vendedor')).ok).toBe(false)
    expect((await ownerAuth.login('Carla', 'clave-nueva')).ok).toBe(true)
  })

  it('bloquea la pantalla al Vendedor (RF-SEG-02)', async () => {
    const sellerAuth = createFakeAuth({ role: 'seller', sellers: [sellerCarla] })

    render(<SellersScreen auth={sellerAuth} />)

    expect(await screen.findByRole('status')).toHaveTextContent('No tienes permiso')
    expect(screen.queryByText('Carla')).not.toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Crear vendedor' })).not.toBeInTheDocument()
  })

  it('muestra el error del servicio si createSeller falla', async () => {
    const failingAuth: AuthService = {
      ...createFakeAuth({ role: 'owner' }),
      createSeller: vi.fn(
        async (): Promise<Result<UserInfo>> => ({
          ok: false,
          error: {
            code: 'SELLER_NAME_TAKEN',
            what: 'No se pudo crear el vendedor.',
            why: 'Ya existe una cuenta con ese nombre en este dispositivo.',
            how: 'Elige otro nombre para el vendedor y vuelve a intentarlo.',
          },
        }),
      ),
    }

    render(<SellersScreen auth={failingAuth} />)

    await screen.findByRole('heading', { name: 'Vendedores' })
    fillCreateForm('Diego', 'clave-segura')

    expect(await screen.findByRole('alert')).toHaveTextContent('Ya existe una cuenta')
  })
})
