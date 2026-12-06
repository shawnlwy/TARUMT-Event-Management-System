import { useEffect, useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import client from '../api/client'
import StatusBadge from '../components/StatusBadge'

export default function OrganizerParticipantsPage() {
  const { eventId } = useParams()
  const [participants, setParticipants] = useState([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState(null)
  const [busyId, setBusyId] = useState(null)

  function fetchParticipants() {
    return client
      .get(`/api/events/${eventId}/participants`)
      .then((res) => {
        setParticipants(res.data)
        setError(null)
      })
      .catch((err) =>
        setError(err.response?.status === 403 ? "You don't manage this event." : 'Failed to load.'),
      )
  }

  function reload() {
    setLoading(true)
    return fetchParticipants().finally(() => setLoading(false))
  }

  useEffect(() => {
    fetchParticipants().finally(() => setLoading(false))
    // fetchParticipants closes over eventId, already this effect's dependency.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [eventId])

  async function manualCheckIn(registration) {
    setBusyId(registration.id)
    try {
      await client.post(`/api/events/${eventId}/check-in`, {
        method: 'manual',
        registration_id: registration.id,
      })
      await reload()
    } catch (err) {
      alert(err.response?.data?.message ?? 'Check-in failed.')
    } finally {
      setBusyId(null)
    }
  }

  if (loading) return <p className="page-loading">Loading participants…</p>
  if (error) return <p className="error">{error}</p>

  const registered = participants.filter((p) => p.status === 'registered')
  const waitlisted = participants.filter((p) => p.status === 'waitlisted')
  const cancelled = participants.filter((p) => p.status === 'cancelled')

  return (
    <div className="page">
      <h1>Participants — event #{eventId}</h1>
      <p>
        <Link to={`/events/${eventId}/check-in`}>Open QR scanner</Link>
        {' · '}
        <Link to={`/events/${eventId}/report`}>Attendance report</Link>
      </p>

      <h2>Registered ({registered.length})</h2>
      <ParticipantTable rows={registered} busyId={busyId} onCheckIn={manualCheckIn} />

      <h2>Waiting list ({waitlisted.length})</h2>
      <ParticipantTable rows={waitlisted} busyId={busyId} />

      <h2>Cancelled ({cancelled.length})</h2>
      <ParticipantTable rows={cancelled} busyId={busyId} />
    </div>
  )
}

function ParticipantTable({ rows, busyId, onCheckIn }) {
  if (rows.length === 0) return <p className="muted">None.</p>

  return (
    <table className="table">
      <thead>
        <tr>
          <th>University ID</th>
          <th>Name</th>
          <th>Status</th>
          {onCheckIn && <th></th>}
        </tr>
      </thead>
      <tbody>
        {rows.map((p) => (
          <tr key={p.id}>
            <td>{p.user.university_id}</td>
            <td>{p.user.full_name}</td>
            <td><StatusBadge status={p.status} /></td>
            {onCheckIn && (
              <td>
                <button disabled={busyId === p.id} onClick={() => onCheckIn(p)}>
                  Manual check-in
                </button>
              </td>
            )}
          </tr>
        ))}
      </tbody>
    </table>
  )
}
