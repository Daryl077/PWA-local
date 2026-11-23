import { useState } from 'react'

type Product = {
  id: string
  name: string
  detail: string
  priceCents: number
}

type PaymentMethod = 'Efectivo' | 'QR' | 'Tarjeta'

const products: Product[] = [
  { id: 'cerveza-pacena', name: 'Cerveza Paceña', detail: 'Lata · 355 ml', priceCents: 1200 },
  { id: 'singani-casa-real', name: 'Singani Casa Real', detail: 'Botella · 750 ml', priceCents: 6800 },
  { id: 'vino-kohlberg', name: 'Vino Kohlberg', detail: 'Botella · 750 ml', priceCents: 5200 },
  { id: 'ron-cartavio', name: 'Ron Cartavio', detail: 'Botella · 750 ml', priceCents: 8400 },
]

const paymentMethods: PaymentMethod[] = ['Efectivo', 'QR', 'Tarjeta']
const numberFormatter = new Intl.NumberFormat('es-BO', { maximumFractionDigits: 0 })
const buttonClasses =
  'min-h-11 rounded-xl border border-stone-300 px-4 font-semibold text-stone-800 transition hover:bg-stone-100 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-amber-600'

function formatCents(cents: number): string {
  const whole = Math.trunc(cents / 100)
  const fraction = String(cents % 100).padStart(2, '0')
  return `Bs ${numberFormatter.format(whole)},${fraction}`
}

export function SalesScreen() {
  const [quantities, setQuantities] = useState<Record<string, number>>({})
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod>('Efectivo')
  const [confirmation, setConfirmation] = useState('')
  const cart = products.filter((product) => (quantities[product.id] ?? 0) > 0)
  const totalCents = cart.reduce(
    (total, product) => total + product.priceCents * (quantities[product.id] ?? 0),
    0,
  )

  function changeQuantity(productId: string, amount: 1 | -1) {
    setQuantities((current) => ({
      ...current,
      [productId]: Math.max(0, (current[productId] ?? 0) + amount),
    }))
    setConfirmation('')
  }

  function checkout() {
    if (totalCents > 0) {
      setConfirmation(`Venta de ${formatCents(totalCents)} confirmada por ${paymentMethod}`)
    }
  }

  return (
    <main className="min-h-screen bg-stone-100 px-4 py-6 text-stone-900 sm:px-6">
      <div className="mx-auto max-w-6xl">
        <header className="mb-6 flex flex-wrap items-center justify-between gap-3">
          <div>
            <p className="text-sm font-semibold uppercase tracking-widest text-amber-700">Punto de venta</p>
            <h1 className="mt-1 text-3xl font-bold">Vender</h1>
          </div>
          <span className="rounded-full bg-amber-100 px-4 py-2 text-sm font-bold text-amber-900">
            Prototipo
          </span>
        </header>

        <div className="grid gap-5 lg:grid-cols-[1.4fr_1fr]">
          <section aria-labelledby="products-title" className="rounded-2xl bg-white p-4 shadow-sm sm:p-6">
            <h2 id="products-title" className="text-xl font-bold">Productos</h2>
            <ul className="mt-4 grid gap-3 sm:grid-cols-2">
              {products.map((product) => (
                <li key={product.id} className="rounded-xl border border-stone-200 p-4">
                  <div className="min-h-16">
                    <h3 className="font-semibold">{product.name}</h3>
                    <p className="mt-1 text-sm text-stone-500">{product.detail}</p>
                  </div>
                  <div className="mt-3 flex items-center justify-between gap-3">
                    <span className="font-bold text-amber-800">{formatCents(product.priceCents)}</span>
                    <div className="flex items-center gap-2">
                      <button
                        aria-label={`Quitar una unidad de ${product.name}`}
                        className={`${buttonClasses} w-11 px-0`}
                        disabled={!quantities[product.id]}
                        onClick={() => changeQuantity(product.id, -1)}
                        type="button"
                      >−</button>
                      <span aria-label={`Cantidad de ${product.name}`} className="w-6 text-center font-semibold">
                        {quantities[product.id] ?? 0}
                      </span>
                      <button
                        aria-label={`Agregar ${product.name}`}
                        className="min-h-11 w-11 rounded-xl bg-amber-700 text-xl font-bold text-white hover:bg-amber-800 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-amber-600"
                        onClick={() => changeQuantity(product.id, 1)}
                        type="button"
                      >+</button>
                    </div>
                  </div>
                </li>
              ))}
            </ul>
          </section>

          <section aria-labelledby="cart-title" className="rounded-2xl bg-white p-4 shadow-sm sm:p-6">
            <h2 id="cart-title" className="text-xl font-bold">Carrito</h2>
            {cart.length ? (
              <ul className="mt-4 divide-y divide-stone-200">
                {cart.map((product) => (
                  <li key={product.id} className="flex justify-between gap-3 py-3 text-sm">
                    <span>{quantities[product.id] ?? 0} × {product.name}</span>
                    <span className="font-semibold">
                      {formatCents(product.priceCents * (quantities[product.id] ?? 0))}
                    </span>
                  </li>
                ))}
              </ul>
            ) : <p className="mt-4 text-stone-500">Agrega productos para iniciar la venta.</p>}

            <div className="mt-4 flex justify-between border-t border-stone-200 pt-4 text-lg font-bold">
              <span>Total</span><span>{formatCents(totalCents)}</span>
            </div>
            <fieldset className="mt-5">
              <legend className="mb-2 text-sm font-semibold">Método de pago</legend>
              <div className="grid grid-cols-3 gap-2">
                {paymentMethods.map((method) => (
                  <button
                    aria-pressed={paymentMethod === method}
                    className={`${buttonClasses} px-2 text-sm ${paymentMethod === method ? 'border-amber-700 bg-amber-50 text-amber-900' : ''}`}
                    key={method}
                    onClick={() => setPaymentMethod(method)}
                    type="button"
                  >{method}</button>
                ))}
              </div>
            </fieldset>
            <button
              className="mt-5 min-h-12 w-full rounded-xl bg-amber-700 px-5 font-bold text-white hover:bg-amber-800 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-amber-600 disabled:cursor-not-allowed disabled:bg-stone-300"
              disabled={!totalCents}
              onClick={checkout}
              type="button"
            >Cobrar</button>
            {confirmation ? <p className="mt-3 rounded-xl bg-emerald-50 p-3 text-sm font-medium text-emerald-900" role="status">{confirmation}</p> : null}
          </section>
        </div>
      </div>
    </main>
  )
}
