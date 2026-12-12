import { useEffect, useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import axios from '../api/client'
import { venueDisplayName } from '../lib/venueDisplayName'
import VenuePagination from './VenuePagination'
import { bookingSlotMinutes, bookingTimes, bookingTimeValue, clockLabel } from '../lib/venueBookingTimes'

const collator = new Intl.Collator(undefined, { numeric: true, sensitivity: 'base' })
const venueColumns = [
  ['venue_id', 'Venue ID'], ['venue_name', 'Venue Name'], ['venue_type', 'Venue Type'],
  ['floor', 'Floor'], ['max_capacity', 'Max Capacity'],
]

export default function VenueAvailabilitySearch({ organizer = false }) {
  const columns = organizer ? venueColumns.slice(1) : venueColumns
  const [params, setParams] = useSearchParams()
  const queryDate = params.get('date') ?? ''
  const queryStart = params.get('start')
  const queryEnd = params.get('end')
  const [date, setDate] = useState(queryDate)
  const [startTime, setStartTime] = useState(() =>
    bookingTimes.slice(0, -1).find((time) => bookingTimeValue(time) === queryStart) ?? bookingTimes[0])
  const [endTime, setEndTime] = useState(() =>
    bookingTimes.find((time) => time > startTime && bookingTimeValue(time) === queryEnd) ?? startTime + bookingSlotMinutes)
  const [response, setResponse] = useState(null)
  const [requestVersion, setRequestVersion] = useState(0)
  const [pageSize, setPageSize] = useState(10)
  const [requestedPage, setRequestedPage] = useState(1)
  const [sort, setSort] = useState({ field: organizer ? 'venue_name' : 'venue_id', direction: 'ascending' })

  const requestKey = queryDate && queryStart && queryEnd
    ? queryDate + ':' + queryStart + ':' + queryEnd + ':' + requestVersion
    : null
  const settled = requestKey && response?.key === requestKey ? response : null
  const searching = Boolean(requestKey && !settled)
  const results = settled?.venues
  const searchError = settled?.error
  const filterSearch = requestKey ? '?' + params.toString() : ''
  const venueDetailsPath = (id) => organizer ? '/organizer/venues/' + id + filterSearch : '/venues?view=' + id

  useEffect(() => {
    if (!requestKey) return
    const controller = new AbortController()
    axios.get('/api/venues/availability', {
      params: { starts_at: queryDate + 'T' + queryStart, ends_at: queryDate + 'T' + queryEnd },
      signal: controller.signal,
    }).then(({ data }) => {
      if (!controller.signal.aborted) setResponse({ key: requestKey, venues: data })
    }).catch((error) => {
      if (!controller.signal.aborted) setResponse({
        key: requestKey,
        error: error.response?.status === 422 ? error.response.data.message : 'Could not check venue availability. Please try again.',
      })
    })
    return () => controller.abort()
  }, [requestKey, queryDate, queryStart, queryEnd])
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

  function checkAvailability(event) {
    event.preventDefault()
    setRequestedPage(1)
    setRequestVersion((version) => version + 1)
    setParams({ date, start: bookingTimeValue(startTime), end: bookingTimeValue(endTime) }, { replace: true })
  }
  return <>
      <section className="directory venue-overview-availability" aria-labelledby="availability-title">
        <div className="section-heading">
          <h2 id="availability-title">Venue Availability</h2>
        </div>
        <form className="venue-overview-search" onSubmit={checkAvailability}>
          <label>Date<input type="date" required value={date} onChange={(event) => setDate(event.target.value)} /></label>
          <label>Start Time
            <select value={startTime} onChange={(event) => {
              const next = Number(event.target.value)
              setStartTime(next)
              if (endTime <= next) setEndTime(next + bookingSlotMinutes)
            }}>
              {bookingTimes.slice(0, -1).map((start) => <option key={start} value={start}>{clockLabel(start)}</option>)}
            </select>
          </label>
          <label>End Time
            <select value={endTime} onChange={(event) => setEndTime(Number(event.target.value))}>
              {bookingTimes.filter((end) => end > startTime).map((end) => <option key={end} value={end}>{clockLabel(end)}</option>)}
            </select>
          </label>
          <button className="primary" type="submit" disabled={searching}>{searching ? 'Checking…' : 'Check Availability'}</button>
        </form>
        {searchError && <p role="alert">{searchError}</p>}
      </section>

      {(searching || results) && <section className="directory" aria-label="Available Venues">
        {searching ? <p className="list-message" role="status">Checking availability…</p> : <>
          <div className="table-wrap">
            <table className={organizer ? 'venue-table organizer-availability-table' : 'venue-table'} aria-label="Available venues">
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
                  {!organizer && <td><span className="venue-code">{venue.venue_code}</span></td>}
                  <td className="venue-name">{organizer
                    ? <Link className="organizer-venue-name" to={venueDetailsPath(venue.venue_id)}>{venueDisplayName(venue.venue_name)}</Link>
                    : venueDisplayName(venue.venue_name)}</td>
                  <td>{venue.venue_type}</td>
                  <td>{venue.floor || '—'}</td>
                  <td>{venue.max_capacity ?? '—'}</td>
                  <td><div className="venue-row-actions">
                    <Link className="venue-view-link" to={venueDetailsPath(venue.venue_id)}
                      title="View" aria-label={'View ' + venueDisplayName(venue.venue_name)}>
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
  </>
}
