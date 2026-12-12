import { useCallback, useState } from 'react'
import { Link } from 'react-router-dom'
import '../styles/event-planning.css'

export default function EventPlanningWorkspace({ Page, admin = false }) {
  const [message, setMessage] = useState(null)
  const notify = useCallback((text, type = 'success') => setMessage({ text, type }), [])

  return (
    <section className="event-planning">
      <nav className="d-flex flex-wrap gap-3 mb-3" aria-label="Event planning">
        {admin ? <Link to="/admin/home">Admin Home</Link> : <>
          <Link to="/organizer/events">My Events</Link>
          <Link to="/organizer/planning">Event Planning</Link>
          <Link to="/organizer/planning/calendar">Calendar</Link>
          <Link to="/organizer/planning/series">Series</Link>
        </>}
      </nav>
      {message && <div className={`alert alert-${message.type === 'error' ? 'danger' : 'success'}`} role={message.type === 'error' ? 'alert' : 'status'}>
        {message.text}
      </div>}
      <Page notify={notify} />
    </section>
  )
}
