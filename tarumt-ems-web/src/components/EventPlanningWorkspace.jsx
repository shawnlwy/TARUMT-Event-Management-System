import { useCallback, useState } from 'react'
import { Link, NavLink } from 'react-router-dom'
import '../styles/event-planning.css'

export default function EventPlanningWorkspace({ Page, admin = false }) {
  const [message, setMessage] = useState(null)
  const notify = useCallback((text, type = 'success') => setMessage({ text, type }), [])

  return (
    <section className="event-planning">
      <nav className="segmented d-flex flex-wrap gap-2 mb-3" aria-label="Event planning">
        {admin ? <Link to="/admin/home">Admin Home</Link> : <>
          <NavLink className="btn btn-sm btn-secondary" end to="/organizer/events">My Events</NavLink>
          <NavLink className="btn btn-sm btn-secondary" end to="/organizer/planning/calendar">Calendar</NavLink>
          <NavLink className="btn btn-sm btn-secondary" end to="/organizer/planning/series">Series</NavLink>
        </>}
      </nav>
      {message && <div className={`alert alert-${message.type === 'error' ? 'danger' : 'success'}`} role={message.type === 'error' ? 'alert' : 'status'}>
        {message.text}
      </div>}
      <Page notify={notify} />
    </section>
  )
}
