import { z } from 'zod'

import type { AppError, Result } from '../../../contracts/common'
import type { UserInfo, UserRecord } from '../../../contracts/entities'
import type { Repository, Storage } from '../../../contracts/storage'
import { hashPassword, isValidPasswordHash } from './password'

const ownerSchema = z.object({
  name: z
    .string()
    .trim()
    .min(2, 'Escribe tu nombre: al menos 2 caracteres.')
    .max(60, 'El nombre no puede tener más de 60 caracteres.'),
  password: z
    .string()
    .min(8, 'La contraseña debe tener al menos 8 caracteres.')
    .max(128, 'La contraseña no puede tener más de 128 caracteres.'),
})

export type FirstRunInput = z.infer<typeof ownerSchema>

const recoverySchema = z.object({
  password: z
    .string()
    .min(8, 'La contraseña debe tener al menos 8 caracteres.')
    .max(128, 'La contraseña no puede tener más de 128 caracteres.'),
})

export type RecoveryInput = z.infer<typeof recoverySchema>

/** Indica si este dispositivo ya tiene una cuenta de Dueño (RF-SEG-01). */
export async function hasOwner(users: Repository<UserRecord>): Promise<boolean> {
  const savedUsers = await users.list()

  return savedUsers.some((user) => user.role === 'owner')
}

/**
 * Verdadero cuando nadie puede administrar el local: no hay ningún Dueño
 * activo con una contraseña válida (P1-05).
 */
export async function needsOwnerRecovery(users: Repository<UserRecord>): Promise<boolean> {
  return lacksUsableOwner(await users.list())
}

/**
 * Fija una contraseña nueva al Dueño solo cuando el dispositivo está en el
 * estado inutilizable de P1-05. Es la única puerta de recuperación local.
 */
export async function recoverOwnerAccess(
  storage: Storage,
  input: unknown,
): Promise<Result<UserInfo>> {
  const parsed = recoverySchema.safeParse(input)
  if (!parsed.success) {
    return { ok: false, error: invalidRecoveryInputError(parsed.error.issues[0]?.message) }
  }

  const passwordHash = await hashPassword(parsed.data.password)

  const recovered = await storage.transaction(async (repositories) => {
    const users = await repositories.users.list()
    if (!lacksUsableOwner(users)) return { status: 'not-needed' } as const

    const owner =
      users.find((user) => user.role === 'owner' && user.active) ??
      users.find((user) => user.role === 'owner')

    if (!owner) return { status: 'missing-owner' } as const

    const updated: UserRecord = { ...owner, active: true, passwordHash }
    await repositories.users.put(updated)
    return { status: 'recovered', user: updated } as const
  })

  if (recovered.status === 'not-needed') {
    return { ok: false, error: recoveryNotNeededError() }
  }
  if (recovered.status === 'missing-owner') {
    return { ok: false, error: ownerNotFoundError() }
  }

  return { ok: true, value: toUserInfo(recovered.user) }
}

function lacksUsableOwner(users: UserRecord[]): boolean {
  return !users.some(
    (user) => user.role === 'owner' && user.active && isValidPasswordHash(user.passwordHash),
  )
}

/**
 * Crea al Dueño una sola vez (RF-SEG-01). Valida con Zod, guarda la contraseña
 * con hash y comprueba dentro de la transacción que no exista otro Dueño.
 */
export async function createOwner(storage: Storage, input: unknown): Promise<Result<UserInfo>> {
  const parsed = ownerSchema.safeParse(input)
  if (!parsed.success) {
    return { ok: false, error: invalidInputError(parsed.error.issues[0]?.message) }
  }

  const passwordHash = await hashPassword(parsed.data.password)
  const record: UserRecord = {
    id: globalThis.crypto.randomUUID(),
    name: parsed.data.name,
    role: 'owner',
    active: true,
    passwordHash,
  }

  const created = await storage.transaction(async (repositories) => {
    if (await hasOwner(repositories.users)) return null

    await repositories.users.put(record)
    return record
  })

  if (!created) return { ok: false, error: ownerAlreadyExistsError() }

  return { ok: true, value: toUserInfo(created) }
}

function invalidRecoveryInputError(detail: string | undefined): AppError {
  return {
    code: 'INVALID_RECOVERY_INPUT',
    what: 'No se pudo restablecer la contraseña.',
    why: detail ?? 'La contraseña nueva no es válida.',
    how: 'Escribe una contraseña de al menos 8 caracteres y vuelve a intentarlo.',
  }
}

function recoveryNotNeededError(): AppError {
  return {
    code: 'RECOVERY_NOT_NEEDED',
    what: 'No hace falta recuperar el acceso.',
    why: 'Ya existe un Dueño activo con una contraseña válida en este dispositivo.',
    how: 'Inicia sesión con la cuenta del Dueño y vuelve a intentarlo.',
  }
}

function ownerNotFoundError(): AppError {
  return {
    code: 'OWNER_NOT_FOUND',
    what: 'No se encontró la cuenta del Dueño.',
    why: 'Este dispositivo no tiene ninguna cuenta de Dueño que recuperar.',
    how: 'Restaura un respaldo o crea el primer Dueño desde el inicio de la aplicación.',
  }
}

function invalidInputError(detail: string | undefined): AppError {
  return {
    code: 'INVALID_OWNER_INPUT',
    what: 'No se pudo crear el Dueño.',
    why: detail ?? 'Los datos del formulario no son válidos.',
    how: 'Revisa tu nombre y tu contraseña, y vuelve a intentarlo.',
  }
}

function ownerAlreadyExistsError(): AppError {
  return {
    code: 'OWNER_ALREADY_EXISTS',
    what: 'No se puede crear otro Dueño.',
    why: 'Este dispositivo ya tiene una cuenta de Dueño.',
    how: 'Inicia sesión con la cuenta existente o restaura un respaldo.',
  }
}

function toUserInfo(record: UserRecord): UserInfo {
  return { id: record.id, name: record.name, role: record.role, active: record.active }
}
