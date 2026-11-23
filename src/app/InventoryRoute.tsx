import { useEffect, useRef, useState } from 'react'
import type { UserInfo } from '../contracts/entities'
import type { Action } from '../contracts/services'
import { LotScreen } from '../features/inventory'
import { getSharedDemoBundle, type DemoInventoryBundle } from './demo-seed'

type Props = {
  user: UserInfo
  can: (action: Action) => boolean
}

export function InventoryRoute({ user, can }: Props) {
  const [bundle, setBundle] = useState<DemoInventoryBundle | null>(null)
  const mountedRef = useRef(true)

  useEffect(() => {
    mountedRef.current = true
    void getSharedDemoBundle().then((b) => {
      if (mountedRef.current) setBundle(b)
    })
    return () => {
      mountedRef.current = false
    }
  }, [])

  if (!bundle) {
    return (
      <div className="flex min-h-48 items-center justify-center">
        <p className="text-stone-500">Cargando inventario...</p>
      </div>
    )
  }

  return (
    <LotScreen
      inventoryService={bundle.inventoryService}
      auth={{ currentUser: () => user, can }}
      products={bundle.products}
      today={bundle.today}
      loadLots={bundle.loadLots}
    />
  )
}
