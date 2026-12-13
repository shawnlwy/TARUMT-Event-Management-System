/**
 * Author: LIM WEI YANG
 * Module: Module 3 - Venue & Floorplan Management
 */

export function venueDisplayName(name) {
  return name?.replace(/_+/g, ' ').trim() || '—'
}
