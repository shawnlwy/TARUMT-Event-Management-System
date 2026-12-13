/**
 * Contributors: TAN LI JUN
 */

import { useEffect, useRef } from 'react'

function ConfirmDialog({ options, onAnswer }) {
  const ref = useRef(null)

  useEffect(() => {
    const dialog = ref.current
    dialog.showModal()
    return () => dialog.close()
  }, [])

  return (
    <dialog
      ref={ref}
      className="confirm-dialog"
      aria-labelledby="confirm-title"
      aria-describedby="confirm-description"
      onCancel={(event) => {
        event.preventDefault()
        onAnswer(false)
      }}
    >
      <div className="confirm-icon" aria-hidden="true">
        !
      </div>
      <h2 id="confirm-title">{options.title}</h2>
      <p id="confirm-description">{options.message}</p>
      <div className="confirm-actions">
        <button
          type="button"
          className="account-button secondary"
          autoFocus
          onClick={() => onAnswer(false)}
        >
          Cancel
        </button>
        <button
          type="button"
          className={`account-button${options.danger ? ' danger' : ''}`}
          onClick={() => onAnswer(true)}
        >
          {options.confirmLabel || 'Confirm'}
        </button>
      </div>
    </dialog>
  )
}

export default ConfirmDialog
