export function venueDisplayName(name) {
  return name?.replace(/_+/g, ' ').trim() || '—'
}
