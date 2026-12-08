import type { AppError, IsoDate, Result } from '../../contracts/common'
import type { UserInfo } from '../../contracts/entities'
import type {
  Action,
  AuthService,
  DailyShiftReport,
  ProductProfitReport,
  ReportsService,
  WasteAndExpiryReport,
} from '../../contracts/services'
import { ReportsServiceImpl } from './domain/reports-service'
import { MemoryStorage } from './testing/memory-storage'

/**
 * Versión en memoria de ReportsService, construida sobre la implementación
 * real (`ReportsServiceImpl`) y un `MemoryStorage` compartido. Sirve para
 * probar los contratos entre módulos sin depender de Dexie.
 *
 * El rol del usuario se elige al crear el fake: con `owner` se accede a los
 * reportes; con `seller` cualquier método devuelve error de permiso.
 */
export function createReportsFake(options?: {
  user?: UserInfo
}): ReportsService {
  const storage = new MemoryStorage()
  const user = options?.user ?? {
    id: 'fake-owner',
    name: 'Dueño Falso',
    role: 'owner' as const,
    active: true,
  }
  const auth = createPermissiveAuth(user)
  const service = new ReportsServiceImpl({ storage, auth })

  return {
    async getDailyShiftSummary(date: IsoDate): Promise<Result<DailyShiftReport[]>> {
      return service.getDailyShiftSummary(date)
    },
    async getProductProfits(
      from: IsoDate,
      to: IsoDate,
    ): Promise<Result<ProductProfitReport[]>> {
      return service.getProductProfits(from, to)
    },
    async getWasteAndExpiryReport(
      from: IsoDate,
      to: IsoDate,
      today: IsoDate,
    ): Promise<Result<WasteAndExpiryReport>> {
      return service.getWasteAndExpiryReport(from, to, today)
    },
    async getReceivables(_today: IsoDate) {
      void _today
      if (!auth.can('view_reports')) {
        return { ok: false, error: notAuthorizedReceivablesError() }
      }
      return { ok: true, value: [] }
    },
  }
}

function notAuthorizedReceivablesError(): AppError {
  return {
    code: 'NOT_AUTHORIZED',
    what: 'No se puede ver el reporte de cuentas por cobrar.',
    why: 'Solo el Dueño con la sesión activa puede consultar los reportes.',
    how: 'Inicia sesión con la cuenta del Dueño y vuelve a intentarlo.',
  }
}

function createPermissiveAuth(user: UserInfo): AuthService {
  return {
    currentUser: () => ({ ...user }),
    login: async () => ({ ok: true, value: { ...user } }),
    logout: () => {},
    lock: () => {},
    can: (action: Action) => action === 'view_reports' ? user.role === 'owner' : true,
    createSeller: async () => ({ ok: false, error: notImplementedError() }),
    setSellerActive: async () => ({ ok: false, error: notImplementedError() }),
    resetSellerPassword: async () => ({ ok: false, error: notImplementedError() }),
    changeOwnPassword: async () => ({ ok: false, error: notImplementedError() }),
    listSellers: async () => [],
  }
}

function notImplementedError(): AppError {
  return { code: '', what: '', why: '', how: '' }
}
