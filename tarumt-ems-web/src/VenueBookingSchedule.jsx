import { useEffect, useState } from 'react'
import axios from './api/client'

const timeZone = 'Asia/Kuala_Lumpur'
const campusOffset = '+08:00'
const formatDate = new Intl.DateTimeFormat('en-MY', { timeZone, day: 'numeric', month: 'short' })
const formatDay = new Intl.DateTimeFormat('en-MY', { timeZone, weekday: 'short' })
const formatDateTime = new Intl.DateTimeFormat('en-MY', { timeZone, dateStyle: 'medium', timeStyle: 'short' })
const slotLength = 30 * 60_000
const slots = Array.from({ length: 26 }, (_, index) => {
  const minutes = 8 * 60 + index * 30
  return [minutes, minutes + 30]
})

function dateKey(date) {
  return date.toISOString().slice(0, 10)
}

function moveDays(key, count) {
  const date = new Date(`${key}T00:00:00Z`)
  date.setUTCDate(date.getUTCDate() + count)
  return dateKey(date)
}

function currentMonday() {
  const campusDate = new Date(Date.now() + 8 * 60 * 60_000)
  return moveDays(dateKey(campusDate), -((campusDate.getUTCDay() + 6) % 7))
}

function clockLabel(minutes) {
  const hour = Math.floor(minutes / 60)
  return `${hour % 12 || 12}:${String(minutes % 60).padStart(2, '0')} ${hour < 12 ? 'AM' : 'PM'}`
}

export default function VenueBookingSchedule({ venueId }) {
  const [week, setWeek] = useState(currentMonday)
  const [response, setResponse] = useState(null)
  const days = Array.from({ length: 7 }, (_, index) => moveDays(week, index))
  const dayStart = (day) => Date.parse(`${day}T00:00:00${campusOffset}`)
  const requestKey = `${venueId}:${week}`
  const loading = response?.key !== requestKey
  const error = !loading && response.error
  const bookings = loading ? [] : response.bookings
  const occupied = bookings.filter(({ status }) => status === 'pending' || status === 'approved').map((booking) => ({
    ...booking, start: Date.parse(booking.starts_at), end: Date.parse(booking.ends_at),
  }))

  useEffect(() => {
    const controller = new AbortController()
    axios.get(`/api/venues/${venueId}/bookings`, { params: { week }, signal: controller.signal })
      .then(({ data }) => setResponse({ key: requestKey, bookings: data, error: false }))
      .catch(() => {
        if (!controller.signal.aborted) {
          setResponse({ key: requestKey, bookings: [], error: true })
        }
      })
    return () => controller.abort()
  }, [requestKey, venueId, week])

  return <>
    <section className="directory" aria-labelledby="booking-schedule-title">
      <div className="section-heading schedule-heading">
        <div>
          <h2 id="booking-schedule-title">Weekly timetable</h2>
          <p>{formatDate.format(dayStart(days[0]))} – {formatDate.format(dayStart(days[6]))}, {days[6].slice(0, 4)} · Malaysia time</p>
        </div>
        <div className="actions">
          <button type="button" onClick={() => setWeek(moveDays(week, -7))}>Previous week</button>
          <button type="button" onClick={() => setWeek(currentMonday())}>This week</button>
          <button type="button" onClick={() => setWeek(moveDays(week, 7))}>Next week</button>
        </div>
      </div>
      <div className="schedule-legend">
        <span className="status booking-approved">Approved</span>
        <span className="status booking-pending">Pending</span>
      </div>
      {loading ? <p className="list-message" role="status">Loading bookings…</p> : error
        ? <p className="list-message" role="alert">Could not load bookings for this week.</p>
        : <div className="table-wrap schedule-scroll" tabIndex={0} aria-label="Weekly booking timetable">
          <table className="schedule-grid">
            <thead><tr>
              <th scope="col">Time</th>
              {days.map((day) => <th scope="col" key={day}>{formatDay.format(dayStart(day))}<small>{formatDate.format(dayStart(day))}</small></th>)}
            </tr></thead>
            <tbody>{slots.map(([minutes, endMinutes], index) => <tr key={minutes}>
              <th scope="row">{clockLabel(minutes)}<small>to {clockLabel(endMinutes)}</small></th>
              {days.map((day) => {
                const start = dayStart(day) + minutes * 60_000
                const matches = occupied.filter((booking) => booking.start < start + slotLength && booking.end > start)
                const labels = matches.filter((booking) => index === 0 || booking.start >= start)
                const description = matches.map((booking) => `${booking.event_title} (${booking.status})`).join(', ')
                const tone = matches.some((booking) => booking.status === 'approved') ? 'booking-approved' : 'booking-pending'
                return <td key={day} className={matches.length ? tone : undefined} title={description || undefined}>
                  {description && <span className="sr-only">{description}</span>}
                  {labels.map((booking) => <span aria-hidden="true" className="slot-title" key={booking.id}>{booking.event_title}</span>)}
                </td>
              })}
            </tr>)}</tbody>
          </table>
        </div>}
    </section>
    <section className="directory" aria-labelledby="booking-list-title">
      <div className="section-heading">
        <h2 id="booking-list-title">Bookings this week</h2>
        {!loading && !error && <span>{bookings.length} {bookings.length === 1 ? 'booking' : 'bookings'}</span>}
      </div>
      {!loading && !error && (bookings.length ? <div className="table-wrap booking-list">
        <table>
          <thead><tr><th scope="col">Event</th><th scope="col">Starts</th><th scope="col">Ends</th><th scope="col">Status</th></tr></thead>
          <tbody>{bookings.map((booking) => <tr key={booking.id}>
            <td>{booking.event_title}</td>
            <td>{formatDateTime.format(new Date(booking.starts_at))}</td>
            <td>{formatDateTime.format(new Date(booking.ends_at))}</td>
            <td><span className={`status booking-${booking.status}`}>{booking.status}</span></td>
          </tr>)}</tbody>
        </table>
      </div> : <p className="list-message">No bookings this week.</p>)}
    </section>
  </>
}
