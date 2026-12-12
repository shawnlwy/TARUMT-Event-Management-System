import { useCallback, useEffect, useState } from 'react'
import api, { formatDateTime, getErrorMessage } from '../api/client'
import StatusBadge from './StatusBadge'

export default function EventStaffModal({ event, onClose, onUpdated, notify }) {
  const [staffList, setStaffList] = useState([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')

  const loadStaff = useCallback(async () => {
    try {
      const { data } = await api.get(`/events/${event.id}/staff`)
      setStaffList(data.data || [])
    } catch (err) {
      setError(getErrorMessage(err, 'Failed to load staff applications.'))
    } finally {
      setLoading(false)
    }
  }, [event.id])

  useEffect(() => {
    let active = true
    api
      .get(`/events/${event.id}/staff`)
      .then(({ data }) => {
        if (active) setStaffList(data.data || [])
      })
      .catch((err) => {
        if (active) setError(getErrorMessage(err, 'Failed to load staff applications.'))
      })
      .finally(() => {
        if (active) setLoading(false)
      })
    return () => {
      active = false
    }
  }, [event.id])

  const reviewStaff = async (staffId, decision) => {
    setError('')
    try {
      await api.patch(`/event-staff/${staffId}/review`, { decision })
      notify(`Staff application ${decision}.`)
      await loadStaff()
      onUpdated()
    } catch (err) {
      setError(getErrorMessage(err, 'Failed to update staff status.'))
    }
  }

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div className="modal modal-lg" onClick={(e) => e.stopPropagation()}>
        <div className="modal-header">
          <div>
            <h3>Event Staff Applications — {event.title}</h3>
            <div className="muted">Approve or reject pending staff, or revoke previously approved staff.</div>
          </div>
          <button className="btn btn-ghost btn-sm" onClick={onClose}>
            ✕
          </button>
        </div>

        <div className="modal-body">
          {error && <div className="alert alert-error">{error}</div>}
          {loading ? (
            <div className="empty-state">Loading staff applications...</div>
          ) : staffList.length === 0 ? (
            <div className="empty-state">No staff applications for this event yet.</div>
          ) : (
            <div className="table-wrap">
              <table>
                <thead>
                  <tr>
                    <th>Applicant</th>
                    <th>Message</th>
                    <th>Status</th>
                    <th>Decided</th>
                    <th>Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {staffList.map((s) => (
                    <tr key={s.id}>
                      <td>
                        <strong>{s.user?.full_name || `User #${s.user_id}`}</strong>
                        <div className="muted">
                          {s.user?.university_id} {s.user?.faculty ? `• ${s.user.faculty}` : ''}
                        </div>
                      </td>
                      <td>{s.message || '—'}</td>
                      <td>
                        <StatusBadge status={s.status} />
                      </td>
                      <td className="muted">
                        {s.decided_at ? `${s.decider?.full_name || 'Organizer'} (${formatDateTime(s.decided_at)})` : '—'}
                      </td>
                      <td>
                        <div className="actions-row">
                          {s.status === 'pending' && (
                            <>
                              <button className="btn btn-success btn-sm" onClick={() => reviewStaff(s.id, 'approved')}>
                                Approve
                              </button>
                              <button className="btn btn-danger btn-sm" onClick={() => reviewStaff(s.id, 'rejected')}>
                                Reject
                              </button>
                            </>
                          )}
                          {s.status === 'approved' && (
                            <button className="btn btn-danger btn-sm" onClick={() => reviewStaff(s.id, 'revoked')}>
                              Revoke
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>

        <div className="modal-footer">
          <button className="btn btn-secondary" onClick={onClose}>
            Close
          </button>
        </div>
      </div>
    </div>
  )
}
