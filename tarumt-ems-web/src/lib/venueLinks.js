/**
 * Author: LIM WEI YANG
 * Module: Module 3 - Venue & Floorplan Management
 */

import { toInputDateTime } from '../api/client'

// Link to the venue detail page with the booking window already filled in.
// Values are stored datetimes (UTC or local); the link uses local date and time.
export function venueDetailHref(venueId, startValue, endValue) {
  const start = toInputDateTime(startValue)
  const end = toInputDateTime(endValue)
  const params = new URLSearchParams({
    startDate: start.slice(0, 10),
    start: start.slice(11, 16),
    endDate: end.slice(0, 10),
    end: end.slice(11, 16),
  })
  return `/organizer/venues/${venueId}?${params.toString()}`
}
