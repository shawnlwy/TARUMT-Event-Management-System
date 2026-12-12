import { useEffect, useState } from 'react'
import api, { formatDateTime, getErrorMessage } from '../api/client'
import StatusBadge from '../components/StatusBadge'

export default function CalendarPage({ notify }) {
  const today = new Date()
  const firstDay = new Date(today.getFullYear(), today.getMonth(), 1).toISOString().slice(0, 10)
  const lastDay = new Date(today.getFullYear(), today.getMonth() + 1, 0).toISOString().slice(0, 10)

  const [startDate, setStartDate] = useState(firstDay)
  const [endDate, setEndDate] = useState(lastDay)
  const [datesMap, setDatesMap] = useState({})
  const [loading, setLoading] = useState(true)

  const fetchCalendar = async () => {
    setLoading(true)
    try {
      const { data } = await api.get('/events/calendar', {
        params: { start_date: startDate, end_date: endDate },
      })
      setDatesMap(data.dates || {})
    } catch (err) {
      notify(getErrorMessage(err, 'Failed to load calendar.'), 'error')
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    let active = true
    api
      .get('/events/calendar', { params: { start_date: startDate, end_date: endDate } })
      .then(({ data }) => {
        if (active) setDatesMap(data.dates || {})
      })
      .catch((err) => {
        if (active) notify(getErrorMessage(err, 'Failed to load calendar.'), 'error')
      })
      .finally(() => {
        if (active) setLoading(false)
      })
    return () => {
      active = false
    }
  }, [startDate, endDate, notify])

  const dateKeys = Object.keys(datesMap).sort()

  return (
    <div>
      <div className="page-header">
        <div>
          <h1 className="page-title">Schedule Explorer</h1>
          <p className="page-subtitle">Approved and published campus events grouped by date.</p>
        </div>
      </div>

      <div className="card filter-bar">
        <div className="form-group">
          <label>Start Date</label>
          <input type="date" value={startDate} onChange={(e) => setStartDate(e.target.value)} />
        </div>
        <div className="form-group">
          <label>End Date</label>
          <input type="date" value={endDate} onChange={(e) => setEndDate(e.target.value)} />
        </div>
        <button className="btn btn-primary" onClick={fetchCalendar}>
          Explore Range
        </button>
      </div>

      {loading ? (
        <div className="card empty-state">Loading schedule...</div>
      ) : dateKeys.length === 0 ? (
        <div className="card empty-state">No approved or published events in this date range.</div>
      ) : (
        <div style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
          {dateKeys.map((dateKey) => (
            <div key={dateKey} className="card">
              <h3 style={{ margin: '0 0 0.75rem', color: 'var(--primary)' }}>{dateKey}</h3>
              <div style={{ display: 'flex', flexDirection: 'column', gap: '0.75rem' }}>
                {datesMap[dateKey].map((item) => (
                  <div key={item.event.id} className="session-box">
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '0.5rem' }}>
                      <strong>{item.event.title}</strong>
                      <StatusBadge status={item.event.status} />
                    </div>
                    <div className="muted">
                      {item.event.category?.name} • Organizer: {item.event.organizer?.full_name}
                    </div>
                    {item.sessions.map((s) => (
                      <div key={s.id} style={{ fontSize: '0.86rem' }}>
                        • <strong>{s.session_title}</strong> ({formatDateTime(s.start_datetime)} – {formatDateTime(s.end_datetime)})
                      </div>
                    ))}
                  </div>
                ))}
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  )
}
