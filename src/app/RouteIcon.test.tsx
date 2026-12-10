import { render } from '@testing-library/react'
import { describe, expect, it } from 'vitest'

import { RouteIcon } from './RouteIcon'

describe('RouteIcon', () => {
  it('usa dibujos distintos para cada sección del menú', () => {
    const paths = ['#/vender', '#/caja', '#/inventario', '#/compras', '#/reportes', '#/vendedores', '#/respaldo']
    const drawings = paths.map((path) => {
      const { container } = render(<RouteIcon path={path} />)
      return container.querySelector('svg')?.innerHTML
    })

    expect(new Set(drawings).size).toBe(paths.length)
  })
})
