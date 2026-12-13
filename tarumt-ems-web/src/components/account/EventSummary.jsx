/**
 * Author: TAN LI JUN
 * Module: Module 1 - Account Management
 */

import { useEffect, useState } from 'react'
import { useAuth } from '../../context/useAuth'
import api from '../../api/axios'

const SUMMARY_FIELDS = [
  ['Registered Events', 'total_registered'],
  ['Attended Events', 'total_attended'],
  ['Upcoming Events', 'upcoming_events'],
  ['Cancelled Registrations', 'cancelled_registrations'],
]

export default function EventSummary() {
  const { token } = useAuth()
  const [result, setResult] = useState(null)
  const [attempt, setAttempt] = useState(0)
  const key = `${token}:${attempt}`

  useEffect(() => {
    if (!token) return
    const controller = new AbortController()
    let disposed = false
    api.get('/profile/registration-summary', { signal: controller.signal })
      .then(({ data }) => {
        const summary = data?.data
        if (!SUMMARY_FIELDS.every(([, field]) => Number.isInteger(summary?.[field]) && summary[field] >= 0)) {
          throw new Error('Invalid registration summary.')
        }
        if (!disposed) setResult({ key, summary })
      })
      .catch(() => {
        if (!disposed) setResult({ key, error: true })
      })
    return () => { disposed = true; controller.abort() }
  }, [key, token])

  const current = result?.key === key ? result : null
  return (
    <section className="account-card">
      <div className="account-card-heading">
        <h2>My Event Participation</h2>
        <p>Your event registration overview.</p>
      </div>
      <div className="event-summary-grid">
        {SUMMARY_FIELDS.map(([label, field]) => (
          <div className="event-summary-item" key={field}>
            <strong>{current?.summary?.[field] ?? '—'}</strong>
            <span>{label}</span>
          </div>
        ))}
      </div>
      {!current && <p className="account-hint" role="status">Loading event registration summary…</p>}
      {current?.error && (
        <p className="account-hint" role="status">
          Event registration service is currently unavailable.{' '}
          <button type="button" className="account-button secondary" onClick={() => setAttempt((n) => n + 1)}>Try Again</button>
        </p>
      )}
    </section>
  )
}
