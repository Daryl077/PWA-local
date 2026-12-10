import { useCallback, useEffect, useState } from 'react'

import type { AppError, Result } from '../../../contracts/common'
import type { Category, Product, ProductImage } from '../../../contracts/entities'
import type { AuthService, InventoryService, ProductView } from '../../../contracts/services'
import type { CategoryInput, ProductInput } from '../domain/schemas'
import { reduceProductImage } from '../domain/product-image'
import { ProductForm } from './ProductForm'
import { ProductList } from './ProductList'
import { ConfirmationDialog } from '../../../shared/confirmation-dialog'
import { ProductPresentations } from './ProductPresentations'
import type { ProductFormImageChange } from './ProductForm'

export type ProductScreenService = Pick<
  InventoryService,
  'listCategories' | 'listProducts' | 'createProduct' | 'createCategory' | 'updateProduct' | 'deleteProduct'
  | 'getProductImage' | 'saveProductImage' | 'removeProductImage'
  | 'listPresentations' | 'createPresentation' | 'updatePresentation'
>

function categoryCreatorIfAllowed(
  auth: Pick<AuthService, 'can'>,
  canManageProducts: boolean,
  createCategory: (input: CategoryInput) => Promise<Category>,
) {
  if (!canManageProducts) return undefined
  if (!auth.can('manage_categories')) return undefined
  return createCategory
}

type Props = {
  inventoryService: ProductScreenService
  auth: Pick<AuthService, 'can'>
  imageProcessor?: typeof reduceProductImage
}

function ProductPresentationList({ products, enabled, inventoryService }: {
  products: readonly ProductView[]
  enabled: boolean
  inventoryService: ProductScreenService
}) {
  if (!enabled) return null
  return <div className="space-y-3">
    {products.map((product) => <ProductPresentations key={product.id} productId={product.id}
      productName={product.name} inventoryService={inventoryService} />)}
  </div>
}

export function ProductScreen({ inventoryService, auth, imageProcessor }: Props) {
  const [products, setProducts] = useState<ProductView[]>([])
  const [categories, setCategories] = useState<Category[]>([])
  const [isLoading, setIsLoading] = useState(true)
  const [error, setError] = useState<AppError | null>(null)
  const [editingProduct, setEditingProduct] = useState<Product | null>(null)
  const [editingImage, setEditingImage] = useState<ProductImage | null>(null)
  const [deletingProduct, setDeletingProduct] = useState<ProductView | null>(null)
  const [isFormOpen, setIsFormOpen] = useState(false)
  const canManage = auth.can('manage_products')
  const showCosts = auth.can('view_costs')

  const reload = useCallback(async () => {
    setIsLoading(true)
    setError(null)
    try {
      const [nextProducts, nextCategories] = await Promise.all([
        inventoryService.listProducts(), inventoryService.listCategories(),
      ])
      setProducts(nextProducts)
      setCategories(nextCategories)
    } catch {
      setError(loadError())
    } finally {
      setIsLoading(false)
    }
  }, [inventoryService])

  useEffect(() => {
    let active = true
    async function loadProducts() {
      try {
        const [nextProducts, nextCategories] = await Promise.all([
          inventoryService.listProducts(), inventoryService.listCategories(),
        ])
        if (active) {
          setProducts(nextProducts)
          setCategories(nextCategories)
        }
      } catch {
        if (active) setError(loadError())
      } finally {
        if (active) setIsLoading(false)
      }
    }
    void loadProducts()
    return () => { active = false }
  }, [inventoryService])

  async function saveProduct(input: ProductInput, imageChange: ProductFormImageChange) {
    const result = editingProduct
      ? await inventoryService.updateProduct({ ...input, id: editingProduct.id })
      : await inventoryService.createProduct(input)
    if (!result.ok) {
      setError(result.error)
      throw new Error(result.error.why)
    }

    if (imageChange.type !== 'keep') {
      const imageResult = imageChange.type === 'replace'
        ? await inventoryService.saveProductImage({ productId: result.value.id, dataBase64: imageChange.dataBase64 })
        : await inventoryService.removeProductImage(result.value.id)
      if (!imageResult.ok) {
        setError(imageResult.error)
        setEditingProduct(result.value)
        await reload()
        throw new Error(imageResult.error.why)
      }
    }

    setIsFormOpen(false)
    setEditingProduct(null)
    setEditingImage(null)
    await reload()
  }

  async function createCategory(input: CategoryInput): Promise<Category> {
    const result = await inventoryService.createCategory(input)
    if (!result.ok) throw new Error(`${result.error.what} ${result.error.why} ${result.error.how}`)
    setCategories(await inventoryService.listCategories())
    return result.value
  }

  const createCategoryForForm = categoryCreatorIfAllowed(auth, canManage, createCategory)

  async function editProduct(product: ProductView) {
    if (product.costCents === null) return
    setEditingProduct({ ...product, costCents: product.costCents })
    try {
      setEditingImage(await inventoryService.getProductImage(product.id))
    } catch {
      setEditingImage(null)
      setError({
        code: 'PRODUCT_IMAGE_LOAD_FAILED',
        what: 'No se pudo cargar la imagen del producto.',
        why: 'El dispositivo no respondió al consultar la foto.',
        how: 'Puedes guardar los datos del producto y volver a intentarlo más tarde.',
      })
    }
    setIsFormOpen(true)
  }

  async function deleteProduct(product: ProductView) {
    const result: Result<void> = await inventoryService.deleteProduct(product.id)
    if (!result.ok) {
      setError(result.error)
      return
    }
    await reload()
  }

  return (
    <section aria-labelledby="products-title" className="mx-auto w-full max-w-3xl space-y-4">
      <header>
        <p className="text-sm font-semibold uppercase tracking-wide text-amber-700">Inventario</p>
        <h1 id="products-title" className="mt-1 text-2xl font-semibold text-stone-900">Productos</h1>
        <p className="mt-2 text-stone-600">Consulta precios y administra el catálogo.</p>
      </header>
      {error ? <p role="alert" className="rounded-lg bg-red-50 p-3 text-sm text-red-800">{error.what} {error.why} {error.how}</p> : null}
      {canManage ? <button type="button" className="min-h-11 w-full rounded-lg bg-amber-600 px-5 font-medium text-white" onClick={() => { setEditingProduct(null); setIsFormOpen(true) }}>Nuevo producto</button> : null}
      {isLoading ? <p role="status" className="text-stone-600">Cargando productos…</p> : null}
      {!isLoading && products.length === 0 ? <p className="text-stone-600">Todavía no hay productos.</p> : null}
      {!isLoading ? <ProductList products={products} showCosts={showCosts} canManage={canManage}
        onEdit={(product) => { void editProduct(product) }} onDelete={(product) => setDeletingProduct(product)} /> : null}
      {!isLoading ? <ProductPresentationList products={products} enabled={canManage}
        inventoryService={inventoryService} /> : null}
      {isFormOpen ? <ProductForm categories={categories} initialProduct={editingProduct} initialImage={editingImage}
        imageProcessor={imageProcessor} onCreateCategory={createCategoryForForm}
        onSubmit={saveProduct}
        onCancel={() => { setEditingProduct(null); setEditingImage(null); setIsFormOpen(false) }} /> : null}
      {deletingProduct ? (
        <ConfirmationDialog
          title="Eliminar producto"
          cancelLabel="Cancelar"
          confirmLabel="Eliminar producto"
          onCancel={() => setDeletingProduct(null)}
          onConfirm={() => {
            const product = deletingProduct
            setDeletingProduct(null)
            void deleteProduct(product)
          }}
        >
          <p>¿Eliminar el producto {deletingProduct.name}?</p>
        </ConfirmationDialog>
      ) : null}
    </section>
  )
}

function loadError(): AppError {
  return {
    code: 'INVENTORY_LOAD_FAILED',
    what: 'No se pudieron cargar los productos.',
    why: 'El dispositivo no respondió al consultar el catálogo.',
    how: 'Revisa el espacio disponible y vuelve a intentarlo.',
  }
}
