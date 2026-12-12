import { useEffect, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import axios from '../api/client'
import PageHeader from '../components/PageHeader'
import VenuePagination from '../components/VenuePagination'
import { bookingSlotMinutes, bookingTimes, bookingTimeValue, clockLabel } from '../lib/venueBookingTimes'
import '../styles/venue.css'
import '../styles/venue-overview.css'

const colors = ['#4269b1', '#178576', '#a85c24', '#7758ab', '#398555', '#bc4f74', '#6b7280', '#987707']
const percentage = new Intl.NumberFormat('en-MY', { style: 'percent', maximumFractionDigits: 1 })
const collator = new Intl.Collator(undefined, { numeric: true, sensitivity: 'base' })
const columns = [
  ['venue_id', 'Venue ID'], ['venue_name', 'Venue Name'], ['venue_type', 'Venue Type'],
  ['floor', 'Floor'], ['max_capacity', 'Max Capacity'],
]

function titleCase(value) {
  return value ? value[0].toUpperCase() + value.slice(1) : 'Unspecified'
}

function VenueChart({ title, venues, group }) {
  const counts = new Map()
  for (const venue of venues) {
    const label = group(venue)
    counts.set(label, (counts.get(label) ?? 0) + 1)
  }

  const entries = [...counts].sort(([left], [right]) => left.localeCompare(right))
  let start = 0
  const slices = []
  for (const [index, [, count]] of entries.entries()) {
    const end = start + count / venues.length * 360
    slices.push(colors[index % colors.length] + ' ' + start + 'deg ' + end + 'deg')
    start = end
  }

  return (
    <section className="directory venue-overview-chart" aria-label={title}>
      <h2>{title}</h2>
      <div className="venue-overview-ring" aria-hidden="true"
        style={slices.length ? { backgroundImage: 'conic-gradient(' + slices.join(', ') + ')' } : undefined}>
        <div><strong>{venues.length}</strong><span>Venues</span></div>
      </div>
      {entries.length ? <ul className="venue-overview-legend">
        {entries.map(([label, count], index) => (
          <li key={label}>
            <span className="venue-overview-swatch" style={{ backgroundColor: colors[index % colors.length] }} aria-hidden="true" />
            <span>{label}</span><span>{count} <small>({percentage.format(count / venues.length)})</small></span>
          </li>
        ))}
      </ul> : <p>No venues yet.</p>}
    </section>
  )
}

export default function VenueOverviewPage() {
  const [venues, setVenues] = useState(null)
  const [loadError, setLoadError] = useState(false)
  const [date, setDate] = useState('')
  const [time, setTime] = useState(bookingTimes[0])
  const [searching, setSearching] = useState(false)
  const [results, setResults] = useState(null)
  const [searchError, setSearchError] = useState('')
  const [pageSize, setPageSize] = useState(10)
  const [requestedPage, setRequestedPage] = useState(1)
  const [sort, setSort] = useState({ field: 'venue_id', direction: 'ascending' })
  const mapDialog = useRef(null)
  const topVenues = venues?.filter((venue) => venue.bookings_count > 0).slice(0, 5) ?? []
  const parentIds = new Set(venues?.map((venue) => venue.parent_venue_id).filter((id) => id != null) ?? [])

  useEffect(() => {
    const controller = new AbortController()
    axios.get('/api/venues/overview', { signal: controller.signal })
      .then(({ data }) => setVenues(data))
      .catch(() => {
        if (!controller.signal.aborted) setLoadError(true)
      })
    return () => controller.abort()
  }, [])

  const sorted = results?.toSorted((left, right) => {
    const a = left[sort.field]
    const b = right[sort.field]
    if (a == null || a === '') return b == null || b === '' ? left.venue_id - right.venue_id : 1
    if (b == null || b === '') return -1
    const order = typeof a === 'number' ? a - b : collator.compare(a, b)
    return (sort.direction === 'ascending' ? order : -order) || left.venue_id - right.venue_id
  }) ?? []
  const lastPage = Math.max(1, Math.ceil(sorted.length / pageSize))
  const page = Math.min(requestedPage, lastPage)
  const firstRecord = (page - 1) * pageSize
  const visible = sorted.slice(firstRecord, firstRecord + pageSize)

  function sortBy(field) {
    setSort((current) => ({
      field,
      direction: current.field === field && current.direction === 'ascending' ? 'descending' : 'ascending',
    }))
    setRequestedPage(1)
  }

  async function checkAvailability(event) {
    event.preventDefault()
    setSearching(true)
    setSearchError('')
    setResults(null)
    setRequestedPage(1)
    try {
      const startsAt = date + 'T' + bookingTimeValue(time)
      const { data } = await axios.get('/api/venues/availability', { params: { starts_at: startsAt } })
      setResults(data)
    } catch (error) {
      setSearchError(error.response?.status === 422
        ? error.response.data.message
        : 'Could not check venue availability. Please try again.')
    } finally {
      setSearching(false)
    }
  }

  return (
    <main className="venue-module venue-overview">
      <PageHeader title="Venue Overview" actions={<>
        <Link className="venue-overview-link" to="/venues">Back to Venues</Link>
        <button type="button" onClick={() => mapDialog.current.showModal()}>
          <i className="bi bi-map me-1" aria-hidden="true" /> Campus Map
        </button>
      </>} />
      {venues ? (
        <div className="venue-overview-charts">
          <VenueChart title="Venue Type" venues={venues} group={(venue) => venue.venue_type || 'Unspecified'} />
          <VenueChart title="Status" venues={venues} group={(venue) => titleCase(venue.status)} />
          <VenueChart title="Bookable" venues={venues} group={(venue) => venue.is_bookable ? 'Bookable' : 'Not Bookable'} />
          <VenueChart title="Parent & Child Venues" venues={venues} group={(venue) => {
            if (venue.parent_venue_id != null) return 'Child'
            return parentIds.has(venue.venue_id) ? 'Parent' : 'Standalone'
          }} />
        </div>
      ) : <p className="list-message" role={loadError ? 'alert' : 'status'}>{loadError ? 'Could not load venue data.' : 'Loading venues…'}</p>}

      {venues && <section className="directory venue-overview-ranking" aria-labelledby="venue-ranking-title">
        <h2 id="venue-ranking-title">Top 5 Most Booked Venues</h2>
        {topVenues.length ? (
          <ol>
            {topVenues.map((venue) => (
              <li key={venue.venue_id}>
                <div className="venue-overview-ranking-row">
                  <div><span className="venue-code">{venue.venue_code}</span> <strong>{venue.venue_name}</strong></div>
                  <span>{venue.bookings_count} {venue.bookings_count === 1 ? 'Booking' : 'Bookings'}</span>
                </div>
                <div className="venue-overview-ranking-track" aria-hidden="true">
                  <div style={{ width: (venue.bookings_count / topVenues[0].bookings_count * 100) + '%' }} />
                </div>
              </li>
            ))}
          </ol>
        ) : <p>No venue bookings yet.</p>}
      </section>}

      <section className="directory venue-overview-availability" aria-labelledby="availability-title">
        <div className="section-heading">
          <h2 id="availability-title">Venue Availability</h2>
        </div>
        <form className="venue-overview-search" onSubmit={checkAvailability}>
          <label>Date<input type="date" required value={date} onChange={(event) => setDate(event.target.value)} /></label>
          <label>Time Slot
            <select value={time} onChange={(event) => setTime(Number(event.target.value))}>
              {bookingTimes.slice(0, -1).map((start) => (
                <option key={start} value={start}>{clockLabel(start)} – {clockLabel(start + bookingSlotMinutes)}</option>
              ))}
            </select>
          </label>
          <button className="primary" type="submit" disabled={searching}>{searching ? 'Checking…' : 'Check Availability'}</button>
        </form>
        {searchError && <p role="alert">{searchError}</p>}
      </section>

      {(searching || results) && <section className="directory" aria-label="Available Venues">
        {searching ? <p className="list-message" role="status">Checking availability…</p> : <>
          <div className="table-wrap">
            <table className="venue-table" aria-label="Available venues">
              <thead><tr>
                {columns.map(([field, label]) => {
                  const active = sort.field === field
                  const icon = active ? (sort.direction === 'ascending' ? 'arrow-up' : 'arrow-down') : 'arrow-down-up'
                  return <th key={field} scope="col" aria-sort={active ? sort.direction : undefined}>
                    <button type="button" className="venue-sort" aria-label={'Sort by ' + label} onClick={() => sortBy(field)}>
                      {label}<i className={'bi bi-' + icon} aria-hidden="true" />
                    </button>
                  </th>
                })}
                <th scope="col">Actions</th>
              </tr></thead>
              <tbody>{visible.length ? visible.map((venue) => (
                <tr key={venue.venue_id}>
                  <td><span className="venue-code">{venue.venue_code}</span></td>
                  <td className="venue-name">{venue.venue_name}</td>
                  <td>{venue.venue_type}</td>
                  <td>{venue.floor || '—'}</td>
                  <td>{venue.max_capacity ?? '—'}</td>
                  <td><div className="venue-row-actions">
                    <Link className="venue-view-link" to={'/venues?view=' + venue.venue_id}
                      title="View" aria-label={'View ' + venue.venue_name}>
                      <i className="bi bi-eye" aria-hidden="true" />
                    </Link>
                  </div></td>
                </tr>
              )) : <tr><td colSpan={columns.length + 1} className="booking-empty">No venues available for this time slot.</td></tr>}</tbody>
            </table>
          </div>
          {visible.length > 0 && <VenuePagination label="Available Venue Pagination" page={page}
            lastPage={lastPage} pageSize={pageSize} firstRecord={firstRecord} visibleCount={visible.length}
            total={sorted.length} onSizeChange={setPageSize} onPageChange={setRequestedPage} />}
        </>}
      </section>}

      <dialog className="venue-overview-map" ref={mapDialog} aria-labelledby="campus-map-title">
        <header>
          <h2 id="campus-map-title">Campus Map</h2>
          <button type="button" onClick={() => mapDialog.current.close()} autoFocus>Close</button>
        </header>
        <img src="/tarumt-campus-map.png" alt="TARUMT Kuala Lumpur Main Campus map showing the East and West campus buildings" />
      </dialog>
    </main>
  )
}
