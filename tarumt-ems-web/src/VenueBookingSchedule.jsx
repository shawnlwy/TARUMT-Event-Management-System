import { useEffect, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import axios from './api/client'
import { bookingSlotMinutes, bookingTimes, clockLabel } from './lib/venueBookingTimes'
import VenueBookingDetails, { BookingDate } from './components/VenueBookingDetails'

const timeZone = 'Asia/Kuala_Lumpur'
const campusOffset = '+08:00'
const formatDate = new Intl.DateTimeFormat('en-MY', { timeZone, day: 'numeric', month: 'short' })
const formatDay = new Intl.DateTimeFormat('en-MY', { timeZone, weekday: 'short' })
const bookingColumns = ['Event', 'Starts At', 'Ends At', 'Status', 'Actions']
const slotLength = bookingSlotMinutes * 60_000
const slots = bookingTimes.slice(0, -1).map((start) => [start, start + bookingSlotMinutes])

function dateKey(date) {
  return date.toISOString().slice(0, 10)
}

function moveDays(key, count) {
  const date = new Date(`${key}T00:00:00Z`)
  date.setUTCDate(date.getUTCDate() + count)
  return dateKey(date)
}

function today() {
  return dateKey(new Date(Date.now() + 8 * 60 * 60_000))
}

function mondayOf(key) {
  const day = new Date(key + 'T00:00:00Z').getUTCDay()
  return moveDays(key, -((day + 6) % 7))
}
export default function VenueBookingSchedule({ venueId, venueCode }) {
  const navigate = useNavigate()
  const [selectedDate, setSelectedDate] = useState(today)
  const [viewedBooking, setViewedBooking] = useState(null)
  const week = mondayOf(selectedDate)
  const [response, setResponse] = useState(null)
  const days = Array.from({ length: 7 }, (_, index) => moveDays(week, index))
  const dayStart = (day) => Date.parse(`${day}T00:00:00${campusOffset}`)
  const requestKey = `${venueId}:${week}`
  const loading = response?.key !== requestKey
  const error = !loading && response.error
  const bookings = loading ? [] : response.bookings
  const occupied = bookings.filter(({ status }) => ['pending', 'approved', 'completed'].includes(status)).map((booking) => ({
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

  if (viewedBooking) return <VenueBookingDetails booking={viewedBooking} onBack={() => setViewedBooking(null)} />

  return <>
    <section className="directory" aria-labelledby="booking-schedule-title">
      <div className="section-heading schedule-heading">
        <div>
          <h2 id="booking-schedule-title">Weekly Timetable</h2>
          <p>{formatDate.format(dayStart(days[0]))} – {formatDate.format(dayStart(days[6]))}, {days[6].slice(0, 4)}</p>
        </div>
        <input type="date" aria-label="Select Date" value={selectedDate} min="0001-01-01" max="9999-12-31" onChange={(event) => {
          if (event.target.validity.valid && event.target.value) setSelectedDate(event.target.value)
        }} />
      </div>
      {loading ? <p className="list-message" role="status">Loading bookings…</p> : error
        ? <p className="list-message" role="alert">Could not load bookings for this week.</p>
        : <div className="table-wrap schedule-scroll" tabIndex={0} aria-label="Weekly booking timetable">
          <table className="schedule-grid">
            <thead><tr>
              <th scope="col">Time</th>
              {days.map((day) => <th scope="col" key={day}>
                {formatDay.format(dayStart(day))}<small>{formatDate.format(dayStart(day))}</small>
              </th>)}
            </tr></thead>
            <tbody>{slots.map(([minutes, endMinutes], index) => <tr key={minutes}>
              <th scope="row">{clockLabel(minutes)}<small>to {clockLabel(endMinutes)}</small></th>
              {days.map((day) => {
                const start = dayStart(day) + minutes * 60_000
                const matches = occupied.filter((booking) => booking.start < start + slotLength && booking.end > start)
                const labels = matches.filter((booking) => index === 0 || booking.start >= start)
                const description = matches.map((booking) => `${booking.event_title ?? 'Manual Booking'} (${booking.status})`).join(', ')
                const tone = matches.some((booking) => booking.status === 'approved') ? 'booking-approved'
                  : matches.some((booking) => booking.status === 'completed') ? 'booking-completed' : 'booking-pending'
                return <td key={day} className={matches.length ? tone : undefined} title={description || undefined}>
                  {description && <span className="sr-only">{description}</span>}
                  {labels.map((booking) => <span aria-hidden="true" className="slot-title" key={booking.id}>{booking.event_title ?? 'Manual Booking'}</span>)}
                </td>
              })}
            </tr>)}</tbody>
          </table>
        </div>}
      <div className="schedule-legend" aria-label="Booking status legend">
        <span className="status booking-approved">Approved</span>
        <span className="status booking-pending">Pending</span>
        <span className="status booking-completed">Completed</span>
      </div>
    </section>
    <section className="directory" aria-labelledby="booking-list-title">
      <div className="section-heading booking-list-heading">
        <h2 id="booking-list-title">This Week's Bookings</h2>
        {!loading && !error && <span aria-live="polite">{bookings.length} {bookings.length === 1 ? 'Booking' : 'Bookings'}</span>}
      </div>
      {!loading && !error && <div className="table-wrap booking-list">
        <table className="venue-table" aria-labelledby="booking-list-title">
          <thead><tr>
            {bookingColumns.map((heading) => <th key={heading} scope="col">{heading}</th>)}
          </tr></thead>
          <tbody>{bookings.length ? bookings.map((booking) => <tr key={booking.id}>
            <td className="venue-name">{booking.event_title ?? '—'}</td>
            <td><BookingDate value={booking.starts_at} /></td>
            <td><BookingDate value={booking.ends_at} /></td>
            <td><span className={`status booking-${booking.status}`}>{booking.status}</span></td>
            <td><div className="venue-row-actions">
              <button type="button" title="View" aria-label={`View booking for ${booking.event_title ?? 'manual booking'}`} onClick={() => setViewedBooking(booking)}>
                <i className="bi bi-eye" aria-hidden="true" />
              </button>
            </div></td>
          </tr>) : <tr><td colSpan={bookingColumns.length} className="booking-empty">No bookings this week.</td></tr>}</tbody>
        </table>
      </div>}
      <footer className="booking-list-actions">
        <button className="primary" type="button" onClick={() =>
          navigate('/venue-bookings?' + new URLSearchParams({ create: '1', venueId: String(venueId), venue: venueCode }))}>
          Add Booking
        </button>
        <button type="button" onClick={() => navigate('/venue-bookings?' + new URLSearchParams({ venue: venueCode }))}>
          View All Booking History
        </button>
      </footer>
    </section>
  </>
}
