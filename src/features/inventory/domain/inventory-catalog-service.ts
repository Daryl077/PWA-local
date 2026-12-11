import type { AppError, Cents, Id, Result } from '../../../contracts/common'
import type { Category, Combo, ComboComponent, Product, ProductPresentation } from '../../../contracts/entities'
import type { AuthService, InventoryService, ProductView } from '../../../contracts/services'
import type { Repositories, Storage } from '../../../contracts/storage'
import { canDeleteCategory, createCategory, updateCategory } from './category'
import { canDeleteProduct, createProduct, updateProduct } from './product'
import {
  categoryInputSchema,
  partialCategoryInputSchema,
  partialComboInputSchema,
  partialProductInputSchema,
  partialProductPresentationInputSchema,
  productInputSchema,
  comboInputSchema,
  productPresentationInputSchema,
  type CategoryInput,
  type ComboInput,
  type ProductInput,
  type ProductPresentationInput,
} from './schemas'

type UpdateCategoryInput = {
  id: Id
  name?: string
  expiryAlertDays?: number
}

type UpdateProductInput = {
  id: Id
  name?: string
  categoryId?: Id
  priceCents?: Cents
  costCents?: Cents
  minStock?: number
  isFavorite?: boolean
  active?: boolean
}

/**
 * Casos de uso del catálogo (INV-009a e INV-009b). Categorías completas y
 * productos completos. Lotes y movimientos se agregan en tareas posteriores.
 */
export class InventoryServiceImpl implements Pick<
  InventoryService,
  | 'listCategories'
  | 'createCategory'
  | 'updateCategory'
  | 'deleteCategory'
  | 'listProducts'
  | 'createProduct'
  | 'updateProduct'
  | 'deleteProduct'
  | 'listPresentations'
  | 'createPresentation'
  | 'updatePresentation'
  | 'listCombos'
  | 'createCombo'
  | 'updateCombo'
  | 'deleteCombo'
> {
  constructor(
    private readonly storage: Storage,
    private readonly auth: AuthService,
  ) {}

  async listCategories(): Promise<Category[]> {
    return await this.storage.repositories.categories.list()
  }

  async createCategory(input: CategoryInput): Promise<Result<Category>> {
    if (!this.auth.can('manage_categories')) {
      return { ok: false, error: notAuthorizedError() }
    }

    const parsed = categoryInputSchema.safeParse(input)
    if (!parsed.success) {
      return { ok: false, error: validationError(parsed.error.issues[0]?.message) }
    }

    const category = createCategory(globalThis.crypto.randomUUID(), parsed.data)
    const normalizedName = normalizeName(category.name)

    return await this.storage.transaction(async (repos): Promise<Result<Category>> => {
      const categories = await repos.categories.list()
      const nameTaken = categories.some(
        (existing) => normalizeName(existing.name) === normalizedName,
      )

      if (nameTaken) {
        return { ok: false, error: categoryNameTakenError() }
      }

      await repos.categories.put(category)
      return { ok: true, value: category }
    })
  }

  async updateCategory(input: UpdateCategoryInput): Promise<Result<Category>> {
    if (!this.auth.can('manage_categories')) {
      return { ok: false, error: notAuthorizedError() }
    }

    const parsed = partialCategoryInputSchema.safeParse({
      name: input.name,
      expiryAlertDays: input.expiryAlertDays,
    })
    if (!parsed.success) {
      return { ok: false, error: validationError(parsed.error.issues[0]?.message) }
    }

    return await this.storage.transaction(async (repos): Promise<Result<Category>> => {
      const existing = await repos.categories.get(input.id)
      if (existing === undefined) {
        return { ok: false, error: categoryNotFoundError() }
      }

      if (parsed.data.name !== undefined) {
        const normalizedName = normalizeName(parsed.data.name)
        const categories = await repos.categories.list()
        const nameTaken = categories.some(
          (category) => category.id !== input.id && normalizeName(category.name) === normalizedName,
        )

        if (nameTaken) {
          return { ok: false, error: categoryNameTakenError() }
        }
      }

      const updated = updateCategory(existing, parsed.data)
      await repos.categories.put(updated)
      return { ok: true, value: updated }
    })
  }

  async deleteCategory(id: Id): Promise<Result<void>> {
    if (!this.auth.can('manage_categories')) {
      return { ok: false, error: notAuthorizedError() }
    }

    return await this.storage.transaction(async (repos): Promise<Result<void>> => {
      const category = await repos.categories.get(id)
      if (category === undefined) {
        return { ok: false, error: categoryNotFoundError() }
      }

      const products = await repos.products.list()
      if (!canDeleteCategory(id, products)) {
        return { ok: false, error: categoryHasProductsError() }
      }

      await repos.categories.delete(id)
      return { ok: true, value: undefined }
    })
  }

  async listProducts(): Promise<ProductView[]> {
    const products = await this.storage.repositories.products.list()
    const canViewCosts = this.auth.can('view_costs')

    return products.map((product) => ({
      ...product,
      costCents: canViewCosts ? product.costCents : null,
    }))
  }

  async listPresentations(productId?: Id): Promise<ProductPresentation[]> {
    const presentations = await this.storage.repositories.presentations.list()
    return presentations.filter((presentation) => productId === undefined || presentation.productId === productId)
  }

  async createPresentation(input: ProductPresentationInput): Promise<Result<ProductPresentation>> {
    if (!this.auth.can('manage_products')) return { ok: false, error: presentationNotAuthorizedError() }

    const parsed = productPresentationInputSchema.safeParse(input)
    if (!parsed.success) return { ok: false, error: presentationValidationError(parsed.error.issues[0]?.message) }

    return await this.storage.transaction(async (repos): Promise<Result<ProductPresentation>> => {
      const product = await repos.products.get(parsed.data.productId)
      if (!product || !product.active) return { ok: false, error: presentationProductNotFoundError() }

      const presentation: ProductPresentation = {
        id: globalThis.crypto.randomUUID(),
        ...parsed.data,
        active: true,
      }
      await repos.presentations.put(presentation)
      return { ok: true, value: presentation }
    })
  }

  async updatePresentation(input: {
    id: Id
    name?: string
    unitsPerPresentation?: number
    priceCents?: Cents
    active?: boolean
  }): Promise<Result<ProductPresentation>> {
    if (!this.auth.can('manage_products')) return { ok: false, error: presentationNotAuthorizedError() }

    const parsed = partialProductPresentationInputSchema.safeParse({
      name: input.name,
      unitsPerPresentation: input.unitsPerPresentation,
      priceCents: input.priceCents,
      active: input.active,
    })
    if (!parsed.success) return { ok: false, error: presentationValidationError(parsed.error.issues[0]?.message) }

    return await this.storage.transaction(async (repos): Promise<Result<ProductPresentation>> => {
      const existing = await repos.presentations.get(input.id)
      if (!existing) return { ok: false, error: presentationNotFoundError() }
      const updated = { ...existing }
      if (parsed.data.name !== undefined) updated.name = parsed.data.name
      if (parsed.data.unitsPerPresentation !== undefined) {
        updated.unitsPerPresentation = parsed.data.unitsPerPresentation
      }
      if (parsed.data.priceCents !== undefined) updated.priceCents = parsed.data.priceCents
      if (parsed.data.active !== undefined) updated.active = parsed.data.active
      await repos.presentations.put(updated)
      return { ok: true, value: updated }
    })
  }

  async listCombos(): Promise<Combo[]> {
    return await this.storage.repositories.combos.list()
  }

  async createCombo(input: ComboInput): Promise<Result<Combo>> {
    if (!this.auth.can('manage_products')) return { ok: false, error: comboNotAuthorizedError() }

    const parsed = comboInputSchema.safeParse(input)
    if (!parsed.success) return { ok: false, error: comboValidationError(parsed.error.issues[0]?.message) }

    return await this.storage.transaction(async (repos): Promise<Result<Combo>> => {
      const componentError = await validateComboProducts(parsed.data.components, parsed.data.priceCents, repos)
      if (componentError) return { ok: false, error: componentError }
      const combo: Combo = { id: globalThis.crypto.randomUUID(), ...parsed.data, active: true }
      await repos.combos.put(combo)
      return { ok: true, value: combo }
    })
  }

  async updateCombo(input: {
    id: Id
    name?: string
    priceCents?: Cents
    components?: Combo['components']
    active?: boolean
  }): Promise<Result<Combo>> {
    if (!this.auth.can('manage_products')) return { ok: false, error: comboNotAuthorizedError() }

    const parsed = partialComboInputSchema.safeParse({
      name: input.name,
      priceCents: input.priceCents,
      components: input.components,
      active: input.active,
    })
    if (!parsed.success) return { ok: false, error: comboValidationError(parsed.error.issues[0]?.message) }

    return await this.storage.transaction(async (repos): Promise<Result<Combo>> => {
      const existing = await repos.combos.get(input.id)
      if (!existing) return { ok: false, error: comboNotFoundError() }
      if (parsed.data.components) {
        const componentError = await validateComboProducts(
          parsed.data.components,
          parsed.data.priceCents ?? existing.priceCents,
          repos,
        )
        if (componentError) return { ok: false, error: componentError }
      }
      const updated = { ...existing }
      if (parsed.data.name !== undefined) updated.name = parsed.data.name
      if (parsed.data.priceCents !== undefined) updated.priceCents = parsed.data.priceCents
      if (parsed.data.components !== undefined) updated.components = parsed.data.components
      if (parsed.data.active !== undefined) updated.active = parsed.data.active
      await repos.combos.put(updated)
      return { ok: true, value: updated }
    })
  }

  async deleteCombo(id: Id): Promise<Result<void>> {
    if (!this.auth.can('manage_products')) return { ok: false, error: comboNotAuthorizedError() }

    try {
      return await this.storage.transaction(async (repos): Promise<Result<void>> => {
        const existing = await repos.combos.get(id)
        if (!existing) return { ok: false, error: comboNotFoundError() }

        const sales = await repos.sales.list()
        const alreadySold = sales.some((sale) =>
          sale.lines.some((line) => line.type === 'combo' && line.comboId === id),
        )
        if (alreadySold) return { ok: false, error: comboAlreadySoldError() }

        try {
          await repos.combos.delete(id)
        } catch (error) {
          if (isForeignKeyError(error)) return { ok: false, error: comboAlreadySoldError() }
          throw error
        }

        return { ok: true, value: undefined }
      })
    } catch (error) {
      if (isForeignKeyError(error)) return { ok: false, error: comboAlreadySoldError() }
      throw error
    }
  }

  async createProduct(input: ProductInput): Promise<Result<Product>> {
    if (!this.auth.can('manage_products')) {
      return { ok: false, error: productNotAuthorizedError() }
    }

    const parsed = productInputSchema.safeParse(input)
    if (!parsed.success) {
      return { ok: false, error: productValidationError(parsed.error.issues[0]?.message) }
    }

    const product = createProduct(globalThis.crypto.randomUUID(), parsed.data)

    return await this.storage.transaction(async (repos): Promise<Result<Product>> => {
      const category = await repos.categories.get(product.categoryId)
      if (category === undefined) {
        return { ok: false, error: productCategoryNotFoundError() }
      }

      await repos.products.put(product)
      return { ok: true, value: product }
    })
  }

  async updateProduct(input: UpdateProductInput): Promise<Result<Product>> {
    if (!this.auth.can('manage_products')) {
      return { ok: false, error: productNotAuthorizedError() }
    }

    const parsed = partialProductInputSchema.safeParse({
      name: input.name,
      categoryId: input.categoryId,
      priceCents: input.priceCents,
      costCents: input.costCents,
      minStock: input.minStock,
      isFavorite: input.isFavorite,
      active: input.active,
    })
    if (!parsed.success) {
      return { ok: false, error: productValidationError(parsed.error.issues[0]?.message) }
    }

    return await this.storage.transaction(async (repos): Promise<Result<Product>> => {
      const existing = await repos.products.get(input.id)
      if (existing === undefined) {
        return { ok: false, error: productNotFoundError() }
      }

      if (parsed.data.categoryId !== undefined) {
        const category = await repos.categories.get(parsed.data.categoryId)
        if (category === undefined) {
          return { ok: false, error: productCategoryNotFoundError() }
        }
      }

      const changes = pickSentProductChanges(input, parsed.data)
      const updated = updateProduct(existing, changes)
      await repos.products.put(updated)
      return { ok: true, value: updated }
    })
  }

  async deleteProduct(id: Id): Promise<Result<void>> {
    if (!this.auth.can('manage_products')) {
      return { ok: false, error: productNotAuthorizedError() }
    }

    return await this.storage.transaction(async (repos): Promise<Result<void>> => {
      const product = await repos.products.get(id)
      if (product === undefined) {
        return { ok: false, error: productNotFoundError() }
      }

      const movements = await repos.stockMovements.list()
      if (canDeleteProduct(id, movements)) {
        await repos.products.delete(id)
        return { ok: true, value: undefined }
      }

      const deactivated = updateProduct(product, { active: false })
      await repos.products.put(deactivated)
      return { ok: true, value: undefined }
    })
  }
}

function normalizeName(name: string): string {
  return name.trim().toLowerCase()
}

/**
 * `partialProductInputSchema` conserva los valores por defecto de `isFavorite` y
 * `active`. Este filtro aplica solo los campos que la persona envió de verdad.
 */
function pickSentProductChanges(
  input: UpdateProductInput,
  parsed: Partial<ProductInput>,
): Partial<ProductInput> {
  const changes: Partial<ProductInput> = {}

  if (parsed.name !== undefined) changes.name = parsed.name
  if (parsed.categoryId !== undefined) changes.categoryId = parsed.categoryId
  if (parsed.priceCents !== undefined) changes.priceCents = parsed.priceCents
  if (parsed.costCents !== undefined) changes.costCents = parsed.costCents
  if (parsed.minStock !== undefined) changes.minStock = parsed.minStock

  if (input.isFavorite !== undefined && parsed.isFavorite !== undefined) {
    changes.isFavorite = parsed.isFavorite
  }
  if (input.active !== undefined && parsed.active !== undefined) {
    changes.active = parsed.active
  }

  return changes
}

function validationError(detail?: string): AppError {
  return {
    code: 'VALIDATION_ERROR',
    what: 'No se pudo guardar la categoría porque los datos no son válidos.',
    why: detail ?? 'Los datos de la categoría no son válidos.',
    how: 'Corrige el campo indicado y vuelve a intentar.',
  }
}

function notAuthorizedError(): AppError {
  return {
    code: 'INVENTORY_NOT_AUTHORIZED',
    what: 'No se pudo completar la operación con categorías.',
    why: 'Solo el Dueño puede crear, editar o eliminar categorías.',
    how: 'Pide al Dueño que haga el cambio o que revise tus permisos.',
  }
}

function categoryNotFoundError(): AppError {
  return {
    code: 'INVENTORY_CATEGORY_NOT_FOUND',
    what: 'No se encontró la categoría.',
    why: 'La categoría que intentas cambiar ya no existe en este dispositivo.',
    how: 'Actualiza la lista de categorías y vuelve a intentar con una que exista.',
  }
}

function categoryNameTakenError(): AppError {
  return {
    code: 'INVENTORY_CATEGORY_NAME_TAKEN',
    what: 'No se pudo guardar la categoría porque el nombre ya está en uso.',
    why: 'Otra categoría tiene el mismo nombre, aunque cambien mayúsculas o espacios.',
    how: 'Elige un nombre distinto para distinguirla en las listas.',
  }
}

function categoryHasProductsError(): AppError {
  return {
    code: 'INVENTORY_CATEGORY_HAS_PRODUCTS',
    what: 'No se pudo eliminar la categoría.',
    why: 'Todavía tiene productos asociados y borrarla dejaría productos sin categoría.',
    how: 'Mueve o elimina primero esos productos, y luego vuelve a intentar.',
  }
}

function productValidationError(detail?: string): AppError {
  return {
    code: 'VALIDATION_ERROR',
    what: 'No se pudo guardar el producto porque los datos no son válidos.',
    why: detail ?? 'Los datos del producto no son válidos.',
    how: 'Corrige el campo indicado y vuelve a intentar.',
  }
}

function productNotAuthorizedError(): AppError {
  return {
    code: 'INVENTORY_NOT_AUTHORIZED',
    what: 'No se pudo completar la operación con productos.',
    why: 'Solo el Dueño puede crear, editar o eliminar productos.',
    how: 'Pide al Dueño que haga el cambio o que revise tus permisos.',
  }
}

function productCategoryNotFoundError(): AppError {
  return {
    code: 'INVENTORY_CATEGORY_NOT_FOUND',
    what: 'No se encontró la categoría del producto.',
    why: 'La categoría seleccionada ya no existe en este dispositivo.',
    how: 'Actualiza la lista de categorías y elige una que exista.',
  }
}

function productNotFoundError(): AppError {
  return {
    code: 'INVENTORY_PRODUCT_NOT_FOUND',
    what: 'No se encontró el producto.',
    why: 'El producto que intentas cambiar ya no existe en este dispositivo.',
    how: 'Actualiza la lista de productos y vuelve a intentar con uno que exista.',
  }
}

async function validateComboProducts(
  components: ComboComponent[],
  comboPriceCents: Cents,
  repositories: Repositories,
): Promise<AppError | null> {
  let normalPriceCents = 0
  for (const component of components) {
    const product = await repositories.products.get(component.productId)
    if (!product) return comboProductNotFoundError(component.productId)
    if (!product.active) return comboProductInactiveError(product.name)
    normalPriceCents += component.quantity * product.priceCents
    if (!Number.isSafeInteger(normalPriceCents)) return comboPriceWeightError()
  }
  if (comboPriceCents > 0 && normalPriceCents === 0) return comboPriceWeightError()
  return null
}

function presentationValidationError(detail?: string): AppError {
  return {
    code: 'INVALID_PRESENTATION',
    what: 'No se pudo guardar la presentación.',
    why: detail ?? 'Los datos de la presentación no son válidos.',
    how: 'Revisa el nombre, las unidades y el precio en bolivianos y vuelve a intentar.',
  }
}

function presentationNotAuthorizedError(): AppError {
  return {
    code: 'NOT_AUTHORIZED',
    what: 'No se pudo gestionar la presentación.',
    why: 'Solo el Dueño puede crear, editar o desactivar presentaciones.',
    how: 'Inicia sesión con la cuenta del Dueño y vuelve a intentarlo.',
  }
}

function presentationProductNotFoundError(): AppError {
  return {
    code: 'PRODUCT_NOT_FOUND',
    what: 'No se pudo crear la presentación.',
    why: 'El producto no existe o está inactivo.',
    how: 'Actualiza el inventario y elige un producto activo.',
  }
}

function presentationNotFoundError(): AppError {
  return {
    code: 'PRESENTATION_NOT_FOUND',
    what: 'No se encontró la presentación.',
    why: 'La presentación que intentas cambiar ya no existe en este dispositivo.',
    how: 'Actualiza la lista y vuelve a intentarlo.',
  }
}

function comboValidationError(detail?: string): AppError {
  return {
    code: 'INVALID_COMBO',
    what: 'No se pudo guardar el combo.',
    why: detail ?? 'Los datos del combo no son válidos.',
    how: 'Revisa el nombre, los componentes, las cantidades y el precio en Bs.',
  }
}

function comboNotAuthorizedError(): AppError {
  return {
    code: 'NOT_AUTHORIZED',
    what: 'No se pudo gestionar el combo.',
    why: 'Solo el Dueño puede crear, editar o desactivar combos.',
    how: 'Inicia sesión con la cuenta del Dueño y vuelve a intentarlo.',
  }
}

function comboNotFoundError(): AppError {
  return {
    code: 'COMBO_NOT_FOUND',
    what: 'No se encontró el combo.',
    why: 'El combo que intentas cambiar ya no existe en este dispositivo.',
    how: 'Actualiza la lista de combos y vuelve a intentarlo.',
  }
}

function comboAlreadySoldError(): AppError {
  return {
    code: 'COMBO_ALREADY_SOLD',
    what: 'No se puede eliminar porque ya se vendió.',
    why: 'Existen ventas registradas que referencian este combo.',
    how: 'Desactívalo para que no aparezca en Vender.',
  }
}

function isForeignKeyError(error: unknown): boolean {
  if (error instanceof Error && 'code' in error && Number(error.code) === 787) return true
  const message = error instanceof Error ? error.message : String(error)
  return /FOREIGN KEY constraint failed|SQLITE_CONSTRAINT_FOREIGNKEY|tiene datos relacionados/i.test(message)
}

function comboProductNotFoundError(productId: Id): AppError {
  return {
    code: 'COMBO_PRODUCT_NOT_FOUND',
    what: 'No se pudo guardar el combo.',
    why: `El producto ${productId} no existe en el inventario.`,
    how: 'Actualiza la lista de productos y elige uno que exista.',
  }
}

function comboProductInactiveError(productName: string): AppError {
  return {
    code: 'COMBO_PRODUCT_INACTIVE',
    what: 'No se pudo guardar el combo.',
    why: `El producto ${productName} está inactivo.`,
    how: 'Activa el producto o elige otro para el combo.',
  }
}

function comboPriceWeightError(): AppError {
  return {
    code: 'COMBO_INVALID_NORMAL_PRICE',
    what: 'No se pudo guardar el combo.',
    why: 'El total de precios normales de sus componentes debe ser mayor que cero y seguro para calcular el reparto.',
    how: 'Ajusta los precios normales de los productos y vuelve a guardar el combo.',
  }
}
