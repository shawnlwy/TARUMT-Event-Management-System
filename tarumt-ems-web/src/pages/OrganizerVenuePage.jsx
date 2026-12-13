/**
 * Author: LIM WEI YANG
 * Module: Module 3 - Venue & Floorplan Management
 */

import { useEffect, useState } from 'react'
import { Link, useLocation, useParams } from 'react-router-dom'
import axios from '../api/client'
import { useAuth } from '../context/useAuth'
import { roleOf } from '../lib/roles'
import { venueDisplayName } from '../lib/venueDisplayName'
import CampusMapButton from '../components/CampusMapButton'
import PageHeader from '../components/PageHeader'
import VenueAvailabilitySearch from '../components/VenueAvailabilitySearch'
import VenueFloorPlanPreview from '../components/VenueFloorPlanPreview'
import '../styles/venue.css'
import '../styles/venue-overview.css'

function RelatedVenueList({ title, venues, showFloor, search, detailsPath }) {
  if (!venues.length) return null

  return (
    <section className="directory venue-related-directory" aria-label={title}>
      <div className="section-heading"><h2>{title}</h2></div>
      <div className="table-wrap">
        <table className="venue-table organizer-availability-table" aria-label={title}>
          <thead><tr>
            <th scope="col">Venue Name</th>
            <th scope="col">Venue Type</th>
            {showFloor && <th scope="col">Floor</th>}
            <th scope="col">Bookable</th>
            <th scope="col">Actions</th>
          </tr></thead>
          <tbody>{venues.map((venue) => (
            <tr key={venue.venue_id}>
              <td className="venue-name"><Link className="organizer-venue-name" to={detailsPath + venue.venue_id + search}>
                {venueDisplayName(venue.venue_name)}
              </Link></td>
              <td>{venue.venue_type}</td>
              {showFloor && <td>{venue.floor || '—'}</td>}
              <td>{venue.is_bookable ? 'Yes' : 'No'}</td>
              <td><div className="venue-row-actions">
                <Link className="venue-view-link" to={detailsPath + venue.venue_id + search}
                  title="View" aria-label={'View ' + venueDisplayName(venue.venue_name)}>
                  <i className="bi bi-eye" aria-hidden="true" />
                </Link>
              </div></td>
            </tr>
          ))}</tbody>
        </table>
      </div>
    </section>
  )
}

function OrganizerVenueDetails({ venueId }) {
  const { search } = useLocation()
  const { user } = useAuth()
  const member = roleOf(user) === 'member'
  const detailsPath = member ? '/venues/details/' : '/organizer/venues/'
  const [data, setData] = useState(null)
  const [error, setError] = useState('')

  useEffect(() => {
    const controller = new AbortController()
    axios.get('/api/organizer/venues/' + venueId, { signal: controller.signal })
      .then(({ data }) => setData(data))
      .catch((failure) => {
        if (!controller.signal.aborted) {
          setError(failure.response?.status === 404 ? 'Venue not available.' : 'Could not load the venue.')
        }
      })
    return () => controller.abort()
  }, [venueId])

  const venue = data?.venue

  return (
    <main className="venue-module venue-overview">
      <PageHeader title={venue ? venueDisplayName(venue.venue_name) : 'Venue Details'} actions={
        <Link className="venue-overview-link" to={member ? '/events' : '/organizer/venues' + search}>{member ? 'Back to Events' : 'Back to Venues'}</Link>
      } />
      {venue ? <>
        <div className="organizer-venue-grid">
          <VenueFloorPlanPreview venueId={venueId} organizer />
          <section className="create-panel" aria-labelledby="organizer-venue-info">
            <h2 id="organizer-venue-info">Venue Info</h2>
            <dl className="fields venue-details">
              <div><dt>Venue Level</dt><dd>{venue.parent_venue_id != null ? 'Child Venue' : 'Main Venue'}</dd></div>
              <div><dt>Venue Type</dt><dd>{venue.venue_type}</dd></div>
              <div><dt>Max Capacity</dt><dd>{venue.max_capacity ?? '—'}</dd></div>
              <div><dt>Bookable</dt><dd className="organizer-bookable-value">
                <input className="venue-switch" type="checkbox" role="switch" aria-label="Bookable"
                  checked={venue.is_bookable} disabled />
                <span>{venue.is_bookable ? 'Yes' : 'No'}</span>
              </dd></div>
              <div className="wide"><dt>Description</dt><dd>{venue.description || '—'}</dd></div>
            </dl>
          </section>
        </div>
        <RelatedVenueList title="Parent Venue" venues={data.parent ? [data.parent] : []} search={search} detailsPath={detailsPath} />
        <RelatedVenueList title="Child Venues" venues={data.children} showFloor search={search} detailsPath={detailsPath} />
      </> : <p className="list-message" role={error ? 'alert' : 'status'}>{error || 'Loading venue…'}</p>}
    </main>
  )
}

export default function OrganizerVenuePage() {
  const { venueId } = useParams()
  if (venueId) return <OrganizerVenueDetails key={venueId} venueId={venueId} />

  return (
    <main className="venue-module venue-overview">
      <PageHeader title="Venue" actions={<CampusMapButton />} />
      <VenueAvailabilitySearch organizer />
    </main>
  )
}
