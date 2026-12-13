/**
 * Author: TAN LI JUN
 * Module: Module 1 - Account Management
 */

import { useEffect, useState } from 'react'
import { useAuth } from '../../context/useAuth'
import api from '../../api/axios'

const dateFormatter = new Intl.DateTimeFormat('en-MY', {
  dateStyle: 'medium',
  timeStyle: 'short',
  timeZone: 'Asia/Kuala_Lumpur',
})

function formatDate(value) {
  if (!value) return 'Not available'
  const date = new Date(value)
  return Number.isNaN(date.getTime()) ? 'Not available' : dateFormatter.format(date)
}

function isAttendanceRecord(record) {
  return record && Number.isInteger(record.event_id) && record.event_id > 0 &&
    Number.isInteger(record.sessions_attended) && record.sessions_attended >= 0 &&
    Number.isInteger(record.session_count) && record.session_count >= 0 &&
    ['title', 'category', 'starts_at', 'ends_at'].every(
      (field) => record[field] === null || typeof record[field] === 'string',
    )
}

export default function AttendanceHistory() {
  const { token } = useAuth()
  const [result, setResult] = useState(null)
  const [attempt, setAttempt] = useState(0)
  const key = `${token}:${attempt}`

  useEffect(() => {
    if (!token) return
    const controller = new AbortController()
    let disposed = false

    api.get('/profile/attendance-history', { signal: controller.signal })
      .then(({ data }) => {
        const records = data?.data
        if (!Array.isArray(records) || !records.every(isAttendanceRecord)) {
          throw new Error('Invalid attendance history.')
        }
        if (!disposed) setResult({ key, records })
      })
      .catch(() => {
        if (!disposed) setResult({ key, error: true })
      })

    return () => { disposed = true; controller.abort() }
  }, [key, token])

  const current = token && result?.key === key ? result : null

  return (
    <section className="account-card">
      <div className="account-card-heading">
        <h2>My Attendance History</h2>
        <p>Your past event attendance records. Times shown in Malaysia time.</p>
      </div>

      {!token && <p className="account-hint" role="status">Please sign in to view attendance history.</p>}
      {token && !current && <p className="account-hint" role="status">Loading attendance history...</p>}
      {current?.error && (
        <p className="account-hint" role="status">
          Attendance history is currently unavailable.{' '}
          <button type="button" className="account-button secondary" onClick={() => setAttempt((n) => n + 1)}>Try Again</button>
        </p>
      )}
      {current?.records?.length === 0 && (
        <p className="account-hint" role="status">No attendance records yet.</p>
      )}
      {!!current?.records?.length && (
        <div className="profile-details">
          {current.records.map((record) => {
            const { sessions_attended: attended, session_count: total } = record
            const validProgress = total > 0 && attended <= total
            return (
              <article className="event-summary-item" key={record.event_id}>
                <h3>{record.title || 'Untitled event'}</h3>
                <span>{record.category || 'Uncategorised'}</span>
                <span>Starts: {formatDate(record.starts_at)}</span>
                <span>Ends: {formatDate(record.ends_at)}</span>
                <strong>{attended} / {total}</strong>
                <span>Sessions Attended</span>
                {validProgress && <progress aria-label="Sessions attended" value={attended} max={total} />}
                <span>{validProgress ? (attended === total ? 'Fully Attended' : attended > 0 ? 'Partially Attended' : 'Not Attended') : 'Attendance status unavailable'}</span>
              </article>
            )
          })}
        </div>
      )}
    </section>
  )
}
