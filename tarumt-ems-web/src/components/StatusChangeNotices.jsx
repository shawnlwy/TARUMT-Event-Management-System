/**
 * Module 4 - Event Registration & Attendance Management
 * Author:   Wee Jun Ze
 * Function: 2.2 Registration Management & Cancellation
 *           2.3 Waiting List Management
 *           2.7 Attendance Tracking & Event Staff
 * Purpose:  Under-navbar notices of changes since the user last looked.
 */

import { useEffect, useRef, useState } from 'react'
import { Alert, Button } from 'react-bootstrap'
import { Link, useLocation } from 'react-router-dom'
import client from '../api/client'
import { useAuth } from '../context/useAuth'
import { isExternal } from '../lib/feedback'
import { canAttend, canHelpRun } from '../lib/roles'
import { acknowledge, diffStatuses } from '../lib/statusChanges'

const MIN_REFRESH_MS = 30000 // re-check on navigation, at most this often

/**
 * One line per thing that changed for this person since they last looked —
 * shown under the navigation bar on every page until they dismiss it.
 */
export default function StatusChangeNotices() {
  const { user } = useAuth()
  const { pathname } = useLocation()
  // Kept with the account they belong to, so signing out (or into another
  // account) never shows someone else's notices.
  const [state, setState] = useState({ userId: null, list: [] })
  const lastCheck = useRef({ userId: null, at: 0 })

  useEffect(() => {
    if (!user || (!canAttend(user) && !canHelpRun(user))) return
    const last = lastCheck.current
    if (last.userId === user.id && Date.now() - last.at < MIN_REFRESH_MS) return
    lastCheck.current = { userId: user.id, at: Date.now() }

    Promise.all([
      canAttend(user) ? client.get('/api/my/registrations').then((r) => r.data) : [],
      canHelpRun(user) ? client.get('/api/my/staff-events').then((r) => r.data) : [],
    ])
      .then(([registrations, applications]) => setState({ userId: user.id, list: diffStatuses(user.id, registrations, applications) }))
      .catch(() => {}) // a notice is a convenience; the pages still show the truth
  }, [user, pathname])

  const notices = user && state.userId === user.id ? state.list : []
  if (notices.length === 0) return null

  function dismiss(list) {
    acknowledge(user.id, list)
    setState((current) => ({ ...current, list: current.list.filter((n) => !list.includes(n)) }))
  }

  return (
    <div className="d-flex flex-column gap-2 mb-3 d-print-none" aria-live="polite">
      {notices.map((n) => (
        <Alert key={n.key} variant={n.variant} className="d-flex flex-wrap align-items-center gap-2 mb-0 py-2" dismissible onClose={() => dismiss([n])}>
          <i className={`bi ${n.icon}`} aria-hidden="true" />
          <span className="me-auto">{n.text}</span>
          {isExternal(n.link)
            ? <a href={n.link} className="small fw-semibold text-reset text-nowrap" onClick={() => dismiss([n])}>{n.linkLabel}</a>
            : <Link to={n.link} className="small fw-semibold text-reset text-nowrap" onClick={() => dismiss([n])}>{n.linkLabel}</Link>}
        </Alert>
      ))}
      {notices.length > 1 && (
        <div className="text-end">
          <Button size="sm" variant="link" className="text-secondary p-0" onClick={() => dismiss(notices)}>Dismiss all</Button>
        </div>
      )}
    </div>
  )
}
