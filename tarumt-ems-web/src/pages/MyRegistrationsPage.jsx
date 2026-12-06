import { Fragment, useEffect, useState } from 'react'
import client from '../api/client'
import StatusBadge from '../components/StatusBadge'

const API_URL = import.meta.env.VITE_API_URL ?? 'http://localhost:8000'

export default function MyRegistrationsPage() {
  const [registrations, setRegistrations] = useState([])
  const [loading, setLoading] = useState(true)
  const [qrOpenFor, setQrOpenFor] = useState(null)
  const [busyId, setBusyId] = useState(null)

  function fetchRegistrations() {
    return client.get('/api/my/registrations').then((res) => setRegistrations(res.data))
  }

  function reload() {
    setLoading(true)
    return fetchRegistrations().finally(() => setLoading(false))
  }

  useEffect(() => {
    fetchRegistrations().finally(() => setLoading(false))
  }, [])

  async function cancel(registration) {
    if (!window.confirm(`Cancel your registration for "${registration.event.title}"?`)) return
    setBusyId(registration.id)
    try {
      await client.delete(`/api/registrations/${registration.id}`)
      await reload()
    } finally {
      setBusyId(null)
    }
  }

  if (loading) return <p className="page-loading">Loading your registrations…</p>

  return (
    <div className="page">
      <h1>My registrations</h1>
      {registrations.length === 0 && <p className="muted">You haven't registered for anything yet.</p>}
      <table className="table">
        <thead>
          <tr>
            <th>Event</th>
            <th>Status</th>
            <th>Registered at</th>
            <th></th>
          </tr>
        </thead>
        <tbody>
          {registrations.map((r) => (
            <Fragment key={r.id}>
              <tr>
                <td>{r.event.title}</td>
                <td>
                  <StatusBadge status={r.status} />
                  {r.status === 'waitlisted' && ` (#${r.waitlist_position})`}
                </td>
                <td>{new Date(r.registered_at).toLocaleString()}</td>
                <td className="actions">
                  {r.status !== 'cancelled' && (
                    <>
                      <button
                        className="link-button"
                        onClick={() => setQrOpenFor(qrOpenFor === r.id ? null : r.id)}
                      >
                        {qrOpenFor === r.id ? 'Hide QR' : 'View QR'}
                      </button>
                      <button
                        className="link-button danger"
                        disabled={busyId === r.id}
                        onClick={() => cancel(r)}
                      >
                        Cancel
                      </button>
                    </>
                  )}
                </td>
              </tr>
              {qrOpenFor === r.id && (
                <tr>
                  <td colSpan={4} className="qr-row">
                    <img
                      src={`${API_URL}/api/registrations/${r.id}/qr-code`}
                      alt={`QR code for ${r.event.title}`}
                      width={180}
                      height={180}
                    />
                    <p className="muted">Show this at check-in.</p>
                  </td>
                </tr>
              )}
            </Fragment>
          ))}
        </tbody>
      </table>
    </div>
  )
}
