import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import client from '../api/client'
import StatusBadge from '../components/StatusBadge'
import { useAuth } from '../context/AuthContext'

export default function EventsListPage() {
  const { user } = useAuth()
  const [events, setEvents] = useState([])
  const [loading, setLoading] = useState(true)
  const [busyId, setBusyId] = useState(null)
  const [message, setMessage] = useState(null)

  function fetchEvents() {
    return client.get('/api/events').then((res) => setEvents(res.data))
  }

  // Loading already starts `true`; reload() (used after register/cancel)
  // re-arms it for an explicit refresh, but the initial effect fetch below
  // just resolves that first `true` state instead of setting it again
  // synchronously inside the effect.
  function reload() {
    setLoading(true)
    return fetchEvents().finally(() => setLoading(false))
  }

  useEffect(() => {
    fetchEvents().finally(() => setLoading(false))
  }, [])

  async function register(event) {
    setBusyId(event.id)
    setMessage(null)
    try {
      const res = await client.post(`/api/events/${event.id}/register`)
      setMessage(
        res.data.status === 'waitlisted'
          ? `Event full — you're #${res.data.waitlist_position} on the waiting list.`
          : "You're registered!",
      )
      await reload()
    } catch (err) {
      setMessage(err.response?.data?.message ?? 'Could not register.')
    } finally {
      setBusyId(null)
    }
  }

  if (loading) return <p className="page-loading">Loading events…</p>

  return (
    <div className="page">
      <h1>Events</h1>
      {message && <p className="notice">{message}</p>}
      {events.length === 0 && <p className="muted">No published events yet.</p>}
      <div className="card-grid">
        {events.map((event) => {
          const seatsLeft = event.max_capacity === 0
            ? null
            : event.max_capacity - event.registered_count
          const full = seatsLeft !== null && seatsLeft <= 0

          return (
            <div className="card" key={event.id}>
              <h2>{event.title}</h2>
              <p className="muted">{event.category?.name}</p>
              <p>{event.description}</p>
              <p className="meta">
                {event.max_capacity === 0
                  ? `${event.registered_count} registered (no capacity limit)`
                  : `${event.registered_count}/${event.max_capacity} seats taken`}
                {event.waitlisted_count > 0 && ` · ${event.waitlisted_count} on waitlist`}
              </p>
              {!user && <Link to="/login">Sign in to register</Link>}
              {user && event.my_status && (
                <p>
                  You're <StatusBadge status={event.my_status} /> for this event —{' '}
                  <Link to="/my/registrations">manage it here</Link>.
                </p>
              )}
              {user && !event.my_status && (
                <button disabled={busyId === event.id} onClick={() => register(event)}>
                  {busyId === event.id ? 'Please wait…' : full ? 'Join waiting list' : 'Register'}
                </button>
              )}
            </div>
          )
        })}
      </div>
    </div>
  )
}
