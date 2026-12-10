import { fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'

import type { Action, AuthService } from '../../../contracts/services'
import { MemoryStorage } from '../testing/memory-storage'
import { InventoryServiceImpl } from '../domain/inventory-service'
import { ProductScreen } from './ProductScreen'

function createAuth(actions: Action[]): AuthService {
  return {
    currentUser: () => null,
    login: async () => ({ ok: false, error: { code: '', what: '', why: '', how: '' } }),
    logout: () => {}, lock: () => {}, can: (action) => actions.includes(action),
    createSeller: async () => ({ ok: false, error: { code: '', what: '', why: '', how: '' } }),
    setSellerActive: async () => ({ ok: false, error: { code: '', what: '', why: '', how: '' } }),
    resetSellerPassword: async () => ({ ok: false, error: { code: '', what: '', why: '', how: '' } }),
    changeOwnPassword: async () => ({ ok: false, error: { code: '', what: '', why: '', how: '' } }),
    listSellers: async () => [],
  }
}

describe('ProductScreen', () => {
  it('permite al Dueño crear y desactivar una presentación con precio escrito en Bs (RF-INV-08)', async () => {
    const storage = new MemoryStorage()
    await storage.categories.put({ id: 'cat-1', name: 'Cervezas', expiryAlertDays: 20 })
    await storage.products.put({ id: 'prod-1', name: 'Cerveza', categoryId: 'cat-1', priceCents: 1400, costCents: 800, minStock: 0, isFavorite: false, active: true })
    const inventory = new InventoryServiceImpl(storage, createAuth(['manage_products']))
    render(<ProductScreen inventoryService={inventory} auth={createAuth(['manage_products'])} />)

    fireEvent.change(await screen.findByLabelText('Nombre', { selector: 'input' }), { target: { value: 'Caja x12' } })
    fireEvent.change(screen.getByLabelText('Unidades por presentación'), { target: { value: '12' } })
    fireEvent.change(screen.getByLabelText('Precio (Bs)'), { target: { value: '150,50' } })
    fireEvent.click(screen.getByRole('button', { name: 'Agregar presentación' }))

    expect(await screen.findByText(/Caja x12 · 12 unidades · Bs 150,50/)).toBeInTheDocument()
    const created = (await storage.repositories.presentations.list())[0]
    expect(created).toMatchObject({ productId: 'prod-1', priceCents: 15_050, active: true })
    const manager = screen.getByRole('region', { name: 'Presentaciones de Cerveza' })
    fireEvent.click(within(manager).getByRole('button', { name: 'Editar' }))
    fireEvent.change(within(manager).getByLabelText('Precio (Bs)'), { target: { value: '155' } })
    fireEvent.click(within(manager).getByRole('button', { name: 'Guardar presentación' }))
    expect(await screen.findByText(/Caja x12 · 12 unidades · Bs 155,00/)).toBeInTheDocument()
    fireEvent.click(within(manager).getByRole('button', { name: 'Desactivar' }))
    expect(await screen.findByText(/Caja x12 · 12 unidades · Bs 155,00 · Desactivada/)).toBeInTheDocument()
    await expect(storage.repositories.presentations.get(created!.id)).resolves.toMatchObject({ active: false })
  })

  it('permite al Dueño crear un producto con validación del dominio', async () => {
    const storage = new MemoryStorage()
    await storage.categories.put({ id: 'cat-1', name: 'Cervezas', expiryAlertDays: 20 })
    render(<ProductScreen inventoryService={new InventoryServiceImpl(storage, createAuth(['manage_products', 'view_costs']))} auth={createAuth(['manage_products', 'view_costs'])} />)

    fireEvent.click(await screen.findByRole('button', { name: 'Nuevo producto' }))
    fireEvent.change(screen.getByLabelText('Nombre'), { target: { value: 'Cerveza rubia' } })
    fireEvent.change(screen.getByLabelText('Precio (Bs)'), { target: { value: '12' } })
    fireEvent.change(screen.getByLabelText('Costo (Bs)'), { target: { value: '8' } })
    fireEvent.change(screen.getByLabelText('Stock mínimo'), { target: { value: '5' } })
    fireEvent.click(screen.getByRole('button', { name: 'Guardar producto' }))

    expect(await screen.findByText('Cerveza rubia')).toBeInTheDocument()
    expect(await screen.findByText('Costo: Bs 8,00')).toBeInTheDocument()
    await expect(storage.products.list()).resolves.toHaveLength(1)
  })

  it('acepta dinero en Bs con coma y permite crear una categoría durante el alta', async () => {
    const storage = new MemoryStorage()
    const auth = createAuth(['manage_products', 'manage_categories', 'view_costs'])
    const inventory = new InventoryServiceImpl(storage, auth)
    render(<ProductScreen inventoryService={inventory} auth={auth} />)

    fireEvent.click(await screen.findByRole('button', { name: 'Nuevo producto' }))
    fireEvent.change(screen.getByLabelText('Nombre'), { target: { value: 'Vino' } })
    fireEvent.click(screen.getByRole('button', { name: 'Crear categoría' }))
    fireEvent.change(screen.getByLabelText('Nombre de la categoría'), { target: { value: 'Vinos' } })
    fireEvent.change(screen.getByLabelText('Días de alerta'), { target: { value: '30' } })
    fireEvent.click(screen.getByRole('button', { name: 'Guardar categoría' }))

    expect(await screen.findByRole('option', { name: 'Vinos' })).toBeInTheDocument()
    fireEvent.change(screen.getByLabelText('Precio (Bs)'), { target: { value: '14,50' } })
    fireEvent.change(screen.getByLabelText('Costo (Bs)'), { target: { value: '9,25' } })
    fireEvent.click(screen.getByRole('button', { name: 'Guardar producto' }))

    expect(await screen.findByText('Vino')).toBeInTheDocument()
    await expect(storage.products.list()).resolves.toMatchObject([
      { priceCents: 1450, costCents: 925 },
    ])
  })

  it('procesa y guarda una imagen elegida desde archivo y muestra su vista previa (RF-INV-09)', async () => {
    const storage = new MemoryStorage()
    await storage.categories.put({ id: 'cat-1', name: 'Cervezas', expiryAlertDays: 20 })
    const imageProcessor = vi.fn(async () => ({ ok: true as const, value: { mimeType: 'image/jpeg' as const, dataBase64: 'QUJD' } }))
    render(<ProductScreen
      inventoryService={new InventoryServiceImpl(storage, createAuth(['manage_products', 'view_costs']))}
      auth={createAuth(['manage_products', 'view_costs'])}
      imageProcessor={imageProcessor}
    />)

    fireEvent.click(await screen.findByRole('button', { name: 'Nuevo producto' }))
    const fileInput = screen.getByLabelText('Elegir imagen')
    expect(fileInput).toHaveAttribute('accept', 'image/*')
    expect(fileInput).not.toHaveAttribute('capture')
    fireEvent.change(fileInput, { target: { files: [new File(['foto'], 'producto.png', { type: 'image/png' })] } })
    expect(await screen.findByRole('img', { name: 'Vista previa del producto' })).toHaveAttribute('src', 'data:image/jpeg;base64,QUJD')

    fireEvent.change(screen.getByLabelText('Nombre'), { target: { value: 'Ron' } })
    fireEvent.change(screen.getByLabelText('Precio (Bs)'), { target: { value: '80' } })
    fireEvent.change(screen.getByLabelText('Costo (Bs)'), { target: { value: '60' } })
    fireEvent.change(screen.getByLabelText('Stock mínimo'), { target: { value: '0' } })
    fireEvent.click(screen.getByRole('button', { name: 'Guardar producto' }))

    await waitFor(async () => expect(await storage.productImages.get((await storage.products.list())[0]!.id)).toMatchObject({
      mimeType: 'image/jpeg', dataBase64: 'QUJD',
    }))
    expect(imageProcessor).toHaveBeenCalledOnce()

    fireEvent.click(await screen.findByRole('button', { name: 'Editar' }))
    expect(await screen.findByRole('img', { name: 'Vista previa del producto' })).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: 'Quitar imagen' }))
    fireEvent.click(screen.getByRole('button', { name: 'Guardar producto' }))
    await waitFor(async () => expect(await storage.productImages.get((await storage.products.list())[0]!.id)).toBeUndefined())
  })

  it('no muestra costos ni acciones de catálogo al Vendedor', async () => {
    const storage = new MemoryStorage()
    await storage.categories.put({ id: 'cat-1', name: 'Cervezas', expiryAlertDays: 20 })
    await storage.products.put({ id: 'prod-1', name: 'Cerveza rubia', categoryId: 'cat-1', priceCents: 1200, costCents: 800, minStock: 5, isFavorite: false, active: true })
    render(<ProductScreen inventoryService={new InventoryServiceImpl(storage, createAuth([]))} auth={createAuth(['view_stock'])} />)

    expect(await screen.findByText('Cerveza rubia')).toBeInTheDocument()
    expect(screen.queryByText(/Costo:/)).not.toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Nuevo producto' })).not.toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Editar' })).not.toBeInTheDocument()
  })

  it('rechaza importes vacíos en vez de guardarlos como cero', async () => {
    const storage = new MemoryStorage()
    await storage.categories.put({ id: 'cat-1', name: 'Cervezas', expiryAlertDays: 20 })
    render(<ProductScreen inventoryService={new InventoryServiceImpl(storage, createAuth(['manage_products']))} auth={createAuth(['manage_products'])} />)

    fireEvent.click(await screen.findByRole('button', { name: 'Nuevo producto' }))
    fireEvent.change(screen.getByLabelText('Nombre'), { target: { value: 'Cerveza rubia' } })
    fireEvent.click(screen.getByRole('button', { name: 'Guardar producto' }))

    expect(await screen.findByRole('alert')).toHaveTextContent('montos válidos en Bs')
    await expect(storage.products.list()).resolves.toEqual([])
  })

  it('pide confirmación accesible antes de eliminar y permite cancelar', async () => {
    const storage = new MemoryStorage()
    await storage.categories.put({ id: 'cat-1', name: 'Cervezas', expiryAlertDays: 20 })
    await storage.products.put({
      id: 'prod-1', name: 'Cerveza rubia', categoryId: 'cat-1', priceCents: 1200,
      costCents: 800, minStock: 5, isFavorite: false, active: true,
    })
    const confirm = vi.spyOn(window, 'confirm').mockReturnValue(true)
    render(
      <ProductScreen
        inventoryService={new InventoryServiceImpl(storage, createAuth(['manage_products']))}
        auth={createAuth(['manage_products'])}
      />,
    )

    fireEvent.click(await screen.findByRole('button', { name: 'Eliminar' }))

    expect(screen.getByRole('alertdialog', { name: 'Eliminar producto' })).toBeInTheDocument()
    expect(confirm).not.toHaveBeenCalled()
    await expect(storage.products.get('prod-1')).resolves.toBeDefined()
    fireEvent.click(screen.getByRole('button', { name: 'Cancelar' }))
    await expect(storage.products.get('prod-1')).resolves.toBeDefined()

    fireEvent.click(screen.getByRole('button', { name: 'Eliminar' }))
    fireEvent.click(await screen.findByRole('button', { name: 'Eliminar producto' }))

    expect(await screen.findByText('Todavía no hay productos.')).toBeInTheDocument()
    await expect(storage.products.get('prod-1')).resolves.toBeUndefined()
  })
})
