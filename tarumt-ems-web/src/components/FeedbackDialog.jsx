/**
 * Author: LIEW JE YI
 * Module: Module 5 - Event Feedback and Evaluation
 */

import { useEffect, useId, useRef } from 'react'
import './FeedbackDialog.css'

export default function FeedbackDialog({ variant, messages, onClose }) {
  const dialog = useRef(null)
  const titleId = useId()
  const messageId = useId()
  const success = variant === 'success'

  useEffect(() => {
    const element = dialog.current
    if (!element.open) element.showModal()
  }, [])

  return (
    <dialog ref={dialog} className="feedback-dialog" aria-labelledby={titleId}
      aria-describedby={messageId} onClose={onClose}>
      <i className={success ? 'bi bi-check-circle feedback-success' : 'bi bi-exclamation-circle feedback-error'}
        aria-hidden="true" />
      <h2 id={titleId}>{success ? 'Success' : 'Unable to Complete'}</h2>
      <div id={messageId}>
        {messages.length === 1 ? <p>{messages[0]}</p> : (
          <ul>{messages.map((message, index) => <li key={index}>{message}</li>)}</ul>
        )}
      </div>
      <form method="dialog">
        <button type="submit" autoFocus>OK</button>
      </form>
    </dialog>
  )
}
