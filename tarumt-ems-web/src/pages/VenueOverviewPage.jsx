/**
 * Author: LIM WEI YANG
 * Module: Module 3 - Venue & Floorplan Management
 */

import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import axios from '../api/client'
import PageHeader from '../components/PageHeader'
import CampusMapButton from '../components/CampusMapButton'
import VenueAvailabilitySearch from '../components/VenueAvailabilitySearch'
import '../styles/venue.css'
import '../styles/venue-overview.css'

const colors = ['#4269b1', '#178576', '#a85c24', '#7758ab', '#398555', '#bc4f74', '#6b7280', '#987707']
const percentage = new Intl.NumberFormat('en-MY', { style: 'percent', maximumFractionDigits: 1 })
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

  return (
    <main className="venue-module venue-overview">
      <PageHeader title="Venue Overview" actions={<>
        <Link className="venue-overview-link" to="/venues">Back to Venues</Link>
        <CampusMapButton />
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

      <VenueAvailabilitySearch />
    </main>
  )
}
