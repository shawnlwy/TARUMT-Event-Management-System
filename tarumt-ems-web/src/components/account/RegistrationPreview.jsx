/**
 * Author: TAN LI JUN
 * Module: Module 1 - Account Management
 */

import { useEffect, useRef } from 'react'

function RegistrationPreview({ form, busy, onCancel, onConfirm }) {
  const ref = useRef(null)

  useEffect(() => {
    const dialog = ref.current
    dialog.showModal()
    return () => dialog.close()
  }, [])

  const fields = [
    ['Full Name', form.full_name],
    ['University ID', form.university_id],
    ['Email Address', form.email],
    ['Phone Number', form.phone],
    ['Faculty', form.faculty],
  ]

  return (
    <dialog
      ref={ref}
      className="confirm-dialog registration-preview"
      aria-labelledby="registration-preview-title"
      onCancel={(event) => {
        event.preventDefault()
        if (!busy) onCancel()
      }}
    >
      <h2 id="registration-preview-title">Review your information</h2>
      <p>Confirm your details before requesting a verification code.</p>
      <dl className="registration-review">
        {fields.map(([label, value]) => (
          <div key={label}>
            <dt>{label}</dt>
            <dd>{value || 'Not provided'}</dd>
          </div>
        ))}
      </dl>
      <div className="confirm-actions">
        <button
          type="button"
          className="account-button secondary"
          disabled={busy}
          onClick={onCancel}
          autoFocus
        >
          Go Back
        </button>
        <button
          type="button"
          className="account-button"
          disabled={busy}
          onClick={onConfirm}
        >
          {busy ? 'Sending...' : 'Confirm & Send Code'}
        </button>
      </div>
    </dialog>
  )
}

export default RegistrationPreview
