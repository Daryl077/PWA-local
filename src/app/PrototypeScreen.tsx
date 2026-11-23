type Props = {
  title: string
}

/** Pantalla marcadora para rutas en desarrollo con la insignia 'Prototipo'. */
export function PrototypeScreen({ title }: Props) {
  return (
    <div className="mx-auto max-w-3xl space-y-4">
      <div className="flex items-center gap-3">
        <h1 className="text-2xl font-semibold text-stone-900">{title}</h1>
        <span className="inline-flex items-center rounded-full bg-amber-100 px-2.5 py-0.5 text-xs font-semibold text-amber-900">
          Prototipo
        </span>
      </div>
      <p className="text-sm text-stone-600">
        Esta pantalla se conectará en una próxima etapa.
      </p>
    </div>
  )
}
