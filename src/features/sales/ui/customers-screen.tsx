import { useEffect, useState, type FormEvent } from 'react'

import type { Customer } from '../../../contracts/entities'
import type { AuthService, CustomerOption, CustomersService, NewCustomerPayment } from '../../../contracts/services'
import { formatCents, parseBsToCents } from '../../../shared/money'

type CustomersScreenProps = {
  auth: Pick<AuthService, 'can'>
  customers: CustomersService
}

export function CustomersScreen({ auth, customers }: CustomersScreenProps) {
  const [customerList, setCustomerList] = useState<Customer[]>([])
  const [options, setOptions] = useState<CustomerOption[]>([])
  const [editing, setEditing] = useState<Customer | null>(null)
  const [name, setName] = useState('')
  const [phone, setPhone] = useState('')
  const [limitInput, setLimitInput] = useState('0')
  const [daysInput, setDaysInput] = useState('15')
  const [selectedCustomerId, setSelectedCustomerId] = useState('')
  const [paymentInput, setPaymentInput] = useState('')
  const [paymentMethod, setPaymentMethod] = useState<'cash' | 'qr'>('cash')
  const [qrConfirmed, setQrConfirmed] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [message, setMessage] = useState<string | null>(null)

  useEffect(() => {
    let active = true
    void loadCustomers(customers).then(({ all, available }) => {
      if (!active) return
      setCustomerList(all)
      setOptions(available)
      setSelectedCustomerId((current) => current || available[0]?.id || '')
    }).catch(() => {
      if (active) setError('No se pudieron cargar los clientes. Actualiza la lista e inténtalo de nuevo.')
    })
    return () => { active = false }
  }, [customers])

  if (!auth.can('manage_purchases')) {
    return <p role="alert" className="rounded-lg bg-red-50 p-4 text-red-800">Solo el Dueño puede administrar clientes.</p>
  }

  async function refresh() {
    const lists = await loadCustomers(customers)
    setCustomerList(lists.all)
    setOptions(lists.available)
  }

  function startEditing(customer: Customer) {
    setEditing(customer)
    setName(customer.name)
    setPhone(customer.phone)
    setLimitInput(String(customer.creditLimitCents / 100))
    setDaysInput(String(customer.creditDays))
    setError(null)
    setMessage(null)
  }

  function resetForm() {
    setEditing(null)
    setName('')
    setPhone('')
    setLimitInput('0')
    setDaysInput('15')
  }

  async function saveCustomer(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setError(null)
    setMessage(null)
    const creditLimitCents = parseBsToCents(limitInput)
    const creditDays = Number(daysInput)
    if (creditLimitCents === null || !Number.isInteger(creditDays) || creditDays <= 0) {
      setError('No se pudo guardar el cliente. Revisa el límite en bolivianos y escribe un plazo entero mayor que cero.')
      return
    }

    const result = editing
      ? await customers.updateCustomer({ id: editing.id, name, phone, creditLimitCents, creditDays })
      : await customers.createCustomer({ name, phone, creditLimitCents, creditDays })
    if (!result.ok) {
      setError(`${result.error.what} ${result.error.why} ${result.error.how}`)
      return
    }

    setMessage(editing ? 'Cliente actualizado.' : 'Cliente creado.')
    resetForm()
    await refresh()
  }

  async function toggleCustomer(customer: Customer) {
    const result = await customers.updateCustomer({ id: customer.id, active: !customer.active })
    if (!result.ok) {
      setError(`${result.error.what} ${result.error.why} ${result.error.how}`)
      return
    }
    setError(null)
    setMessage(customer.active ? 'Cliente desactivado.' : 'Cliente activado.')
    await refresh()
  }

  async function registerPayment(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setError(null)
    setMessage(null)
    const amountCents = parseBsToCents(paymentInput)
    if (!selectedCustomerId || amountCents === null || amountCents <= 0) {
      setError('No se pudo registrar el abono. Elige un cliente y escribe un monto mayor que Bs 0.')
      return
    }
    if (paymentMethod === 'qr' && !qrConfirmed) {
      setError('No se pudo registrar el abono. Confirma que recibiste el comprobante QR.')
      return
    }

    const payment: NewCustomerPayment = paymentMethod === 'cash'
      ? { customerId: selectedCustomerId, amountCents, method: 'cash' }
      : { customerId: selectedCustomerId, amountCents, method: 'qr', receiptConfirmed: true }
    const result = await customers.registerPayment(payment)
    if (!result.ok) {
      setError(`${result.error.what} ${result.error.why} ${result.error.how}`)
      return
    }

    setMessage(`Abono de ${formatCents(result.value.amountCents)} registrado.`)
    setPaymentInput('')
    setQrConfirmed(false)
    await refresh()
  }

  const optionsById = new Map(options.map((option) => [option.id, option]))
  const selectedOption = optionsById.get(selectedCustomerId)

  return (
    <section className="space-y-6">
      <header>
        <h1 className="text-2xl font-bold text-stone-900">Clientes</h1>
        <p className="mt-1 text-stone-600">Administra límites de crédito, plazos y abonos.</p>
      </header>

      {error ? <p role="alert" className="rounded-lg bg-red-50 p-3 text-sm text-red-800">{error}</p> : null}
      {message ? <p role="status" className="rounded-lg bg-green-50 p-3 text-sm text-green-800">{message}</p> : null}

      <CustomerEditor
        editing={editing}
        name={name}
        phone={phone}
        limitInput={limitInput}
        daysInput={daysInput}
        onNameChange={setName}
        onPhoneChange={setPhone}
        onLimitChange={setLimitInput}
        onDaysChange={setDaysInput}
        onSubmit={saveCustomer}
        onCancel={resetForm}
      />
      <CustomerList customers={customerList} optionsById={optionsById} onEdit={startEditing} onToggle={(customer) => void toggleCustomer(customer)} />
      <CustomerPaymentForm
        options={options}
        selectedCustomerId={selectedCustomerId}
        outstandingCents={Math.max(0, (customerList.find((customer) => customer.id === selectedCustomerId)?.creditLimitCents ?? 0) - (selectedOption?.availableCreditCents ?? 0))}
        paymentInput={paymentInput}
        paymentMethod={paymentMethod}
        qrConfirmed={qrConfirmed}
        onCustomerChange={setSelectedCustomerId}
        onAmountChange={setPaymentInput}
        onMethodChange={setPaymentMethod}
        onQrChange={setQrConfirmed}
        onSubmit={registerPayment}
      />
    </section>
  )
}

type CustomerEditorProps = {
  editing: Customer | null
  name: string
  phone: string
  limitInput: string
  daysInput: string
  onNameChange(value: string): void
  onPhoneChange(value: string): void
  onLimitChange(value: string): void
  onDaysChange(value: string): void
  onSubmit(event: FormEvent<HTMLFormElement>): void
  onCancel(): void
}

function CustomerEditor(props: CustomerEditorProps) {
  const { editing, name, phone, limitInput, daysInput } = props
  return (
    <form onSubmit={(event) => void props.onSubmit(event)} className="grid gap-3 rounded-xl border border-stone-200 bg-white p-4 sm:grid-cols-2">
      <h2 className="text-lg font-semibold sm:col-span-2">{editing ? 'Editar cliente' : 'Nuevo cliente'}</h2>
      <label className="grid gap-1 text-sm font-medium">Nombre
        <input required value={name} onChange={(event) => props.onNameChange(event.target.value)} className="min-h-11 rounded-lg border border-stone-300 px-3" />
      </label>
      <label className="grid gap-1 text-sm font-medium">Teléfono
        <input value={phone} onChange={(event) => props.onPhoneChange(event.target.value)} inputMode="tel" className="min-h-11 rounded-lg border border-stone-300 px-3" />
      </label>
      <label className="grid gap-1 text-sm font-medium">Límite de crédito (Bs)
        <input required value={limitInput} onChange={(event) => props.onLimitChange(event.target.value)} inputMode="decimal" className="min-h-11 rounded-lg border border-stone-300 px-3" />
      </label>
      <label className="grid gap-1 text-sm font-medium">Plazo de crédito (días)
        <input required type="number" min="1" step="1" value={daysInput} onChange={(event) => props.onDaysChange(event.target.value)} inputMode="numeric" className="min-h-11 rounded-lg border border-stone-300 px-3" />
      </label>
      <div className="flex flex-wrap gap-2 sm:col-span-2">
        <button type="submit" className="min-h-11 rounded-lg bg-emerald-700 px-4 font-semibold text-white">{editing ? 'Guardar cambios' : 'Crear cliente'}</button>
        {editing ? <button type="button" onClick={props.onCancel} className="min-h-11 rounded-lg border border-stone-300 px-4">Cancelar</button> : null}
      </div>
    </form>
  )
}

type CustomerListProps = {
  customers: Customer[]
  optionsById: Map<string, CustomerOption>
  onEdit(customer: Customer): void
  onToggle(customer: Customer): void
}

function CustomerList({ customers, optionsById, onEdit, onToggle }: CustomerListProps) {
  return (
    <section aria-labelledby="customer-list-title" className="space-y-3">
      <h2 id="customer-list-title" className="text-lg font-semibold">Lista de clientes</h2>
      {customers.map((customer) => <CustomerCard key={customer.id} customer={customer} option={optionsById.get(customer.id)} onEdit={onEdit} onToggle={onToggle} />)}
      {customers.length === 0 ? <p className="text-stone-600">Aún no hay clientes registrados.</p> : null}
    </section>
  )
}

function CustomerCard({ customer, option, onEdit, onToggle }: {
  customer: Customer
  option: CustomerOption | undefined
  onEdit(customer: Customer): void
  onToggle(customer: Customer): void
}) {
  const outstandingCents = option ? Math.max(0, customer.creditLimitCents - option.availableCreditCents) : 0
  return (
    <article className="grid gap-3 rounded-xl border border-stone-200 bg-white p-4 sm:grid-cols-[1fr_auto] sm:items-center">
      <div>
        <h3 className="font-semibold">{customer.name}</h3>
        <p className="text-sm text-stone-600">Teléfono: {customer.phone || 'Sin teléfono'} · Límite: {formatCents(customer.creditLimitCents)} · Plazo: {customer.creditDays} días</p>
        <p className="text-sm text-stone-600">Saldo: {formatCents(outstandingCents)} · {customer.active ? 'Activo' : 'Inactivo'}</p>
      </div>
      <div className="flex flex-wrap gap-2">
        <button type="button" onClick={() => onEdit(customer)} aria-label={`Editar ${customer.name}`} className="min-h-11 rounded-lg border border-stone-300 px-3">Editar {customer.name}</button>
        <button type="button" onClick={() => onToggle(customer)} className="min-h-11 rounded-lg border border-stone-300 px-3">{customer.active ? 'Desactivar' : 'Activar'} {customer.name}</button>
      </div>
    </article>
  )
}

type CustomerPaymentFormProps = {
  options: CustomerOption[]
  selectedCustomerId: string
  outstandingCents: number
  paymentInput: string
  paymentMethod: 'cash' | 'qr'
  qrConfirmed: boolean
  onCustomerChange(value: string): void
  onAmountChange(value: string): void
  onMethodChange(value: 'cash' | 'qr'): void
  onQrChange(value: boolean): void
  onSubmit(event: FormEvent<HTMLFormElement>): void
}

function CustomerPaymentForm(props: CustomerPaymentFormProps) {
  return (
    <form onSubmit={(event) => void props.onSubmit(event)} className="grid gap-3 rounded-xl border border-stone-200 bg-white p-4 sm:grid-cols-2">
      <h2 className="text-lg font-semibold sm:col-span-2">Registrar abono</h2>
      <label className="grid gap-1 text-sm font-medium sm:col-span-2">Cliente para el abono
        <select value={props.selectedCustomerId} onChange={(event) => props.onCustomerChange(event.target.value)} className="min-h-11 rounded-lg border border-stone-300 px-3">
          {props.options.map((option) => <option key={option.id} value={option.id}>{option.name}</option>)}
        </select>
      </label>
      <p className="text-sm text-stone-700 sm:col-span-2">Saldo pendiente: {formatCents(props.outstandingCents)}</p>
      <label className="grid gap-1 text-sm font-medium">Monto del abono (Bs)
        <input value={props.paymentInput} onChange={(event) => props.onAmountChange(event.target.value)} inputMode="decimal" className="min-h-11 rounded-lg border border-stone-300 px-3" />
      </label>
      <fieldset className="grid gap-2">
        <legend className="text-sm font-medium">Método de abono</legend>
        <label className="flex min-h-11 items-center gap-2"><input type="radio" name="payment-method" checked={props.paymentMethod === 'cash'} onChange={() => props.onMethodChange('cash')} /> Efectivo</label>
        <label className="flex min-h-11 items-center gap-2"><input type="radio" name="payment-method" checked={props.paymentMethod === 'qr'} onChange={() => props.onMethodChange('qr')} /> QR</label>
      </fieldset>
      {props.paymentMethod === 'qr' ? <label className="flex min-h-11 items-center gap-2 sm:col-span-2"><input type="checkbox" checked={props.qrConfirmed} onChange={(event) => props.onQrChange(event.target.checked)} /> Confirmo que recibí el comprobante QR</label> : null}
      <button type="submit" className="min-h-11 rounded-lg bg-emerald-700 px-4 font-semibold text-white sm:col-span-2">Registrar abono</button>
    </form>
  )
}

async function loadCustomers(customers: CustomersService): Promise<{ all: Customer[]; available: CustomerOption[] }> {
  const [all, available] = await Promise.all([customers.listCustomers(), customers.listCustomerOptions()])
  return { all, available }
}
