import { useEffect, useRef, type ReactNode } from 'react'

type ConfirmationDialogProps = {
  title: string
  children: ReactNode
  confirmLabel: string
  cancelLabel: string
  onConfirm: () => void
  onCancel: () => void
  secondaryAction?: { label: string; onClick: () => void }
  confirmDisabled?: boolean
}

export function ConfirmationDialog({
  title,
  children,
  confirmLabel,
  cancelLabel,
  onConfirm,
  onCancel,
  secondaryAction,
  confirmDisabled = false,
}: ConfirmationDialogProps) {
  const dialog = useRef<HTMLDivElement>(null)
  const cancelButton = useRef<HTMLButtonElement>(null)

  useEffect(() => {
    cancelButton.current?.focus()
    const handleKeyDown = (event: KeyboardEvent) => handleDialogKeyDown(event, dialog.current, onCancel)
    document.addEventListener('keydown', handleKeyDown)
    return () => document.removeEventListener('keydown', handleKeyDown)
  }, [onCancel])

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
      <section
        ref={dialog}
        role="alertdialog"
        aria-modal="true"
        aria-labelledby="confirmation-dialog-title"
        className="w-full max-w-md rounded-xl bg-white p-5 shadow-xl"
      >
        <h2 id="confirmation-dialog-title" className="text-lg font-semibold text-stone-900">
          {title}
        </h2>
        <div className="mt-3 space-y-2 text-sm text-stone-700">{children}</div>
        <div className="mt-5 flex flex-wrap justify-end gap-2">
          <button
            ref={cancelButton}
            type="button"
            onClick={onCancel}
            className="min-h-11 rounded-lg border border-stone-300 px-4 font-medium text-stone-800"
          >
            {cancelLabel}
          </button>
          {secondaryAction ? (
            <button
              type="button"
              onClick={secondaryAction.onClick}
              className="min-h-11 rounded-lg border border-stone-300 px-4 font-medium text-stone-800"
            >
              {secondaryAction.label}
            </button>
          ) : null}
          <button
            type="button"
            onClick={onConfirm}
            disabled={confirmDisabled}
            className="min-h-11 rounded-lg bg-amber-600 px-4 font-medium text-white disabled:opacity-50"
          >
            {confirmLabel}
          </button>
        </div>
      </section>
    </div>
  )
}

function handleDialogKeyDown(
  event: KeyboardEvent,
  dialog: HTMLDivElement | null,
  onCancel: () => void,
): void {
  if (event.key === 'Escape') {
    onCancel()
    return
  }
  if (event.key === 'Tab') trapTabNavigation(event, dialog)
}

function trapTabNavigation(event: KeyboardEvent, dialog: HTMLDivElement | null): void {
  const buttons = dialog?.querySelectorAll<HTMLButtonElement>('button:not(:disabled)')
  if (!buttons?.length) return
  const first = buttons[0]
  const last = buttons[buttons.length - 1]
  if (event.shiftKey && document.activeElement === first) {
    event.preventDefault()
    last?.focus()
  } else if (!event.shiftKey && document.activeElement === last) {
    event.preventDefault()
    first?.focus()
  }
}
