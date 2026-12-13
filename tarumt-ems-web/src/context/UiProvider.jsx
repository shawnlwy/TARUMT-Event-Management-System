/**
 * Contributors: LIM WEI YANG, TAN LI JUN
 * Type: Shared / integrated
 * Related Module Owners (inferred from scope): TAN LI JUN, CHEE CHUUN MUN, LIM WEI YANG, WEE JUN ZE, LIEW JE YI
 */

import { useCallback, useEffect, useRef, useState } from 'react'
import { UiContext } from './useUi'
import ConfirmDialog from '../components/ui/ConfirmDialog'
import '../styles/ui.css'

function UiProvider({ children }) {
  const [dialog, setDialog] = useState(null)
  const [notice, setNotice] = useState(null)
  const pending = useRef(null)

  function confirm(options) {
    if (pending.current) return Promise.resolve(false)

    return new Promise((resolve) => {
      pending.current = resolve
      setDialog(options)
    })
  }

  function answer(accepted) {
    const resolve = pending.current
    pending.current = null
    setDialog(null)
    resolve?.(accepted)
  }

  const notify = useCallback((message, type = 'success') => {
    setNotice({ message, type })
  }, [])

  useEffect(() => {
    if (!notice) return
    const timer = window.setTimeout(() => setNotice(null), 5000)
    return () => window.clearTimeout(timer)
  }, [notice])

  return (
    <UiContext.Provider value={{ confirm, notify }}>
      {children}
      {notice && (
        <div className={`ui-toast ${notice.type}`}>
          <span className="ui-toast-icon" aria-hidden="true">
            <i className={`bi bi-${notice.type === 'error' ? 'exclamation-circle' : 'check2'}`} />
          </span>
          <span
            className="ui-toast-message"
            role={notice.type === 'error' ? 'alert' : 'status'}
          >
            {notice.message}
          </span>
          <button
            type="button"
            className="ui-toast-close"
            aria-label="Dismiss notification"
            onClick={() => setNotice(null)}
          >
            <i className="bi bi-x-lg" aria-hidden="true" />
          </button>
        </div>
      )}
      {dialog && <ConfirmDialog options={dialog} onAnswer={answer} />}
    </UiContext.Provider>
  )
}

export default UiProvider
