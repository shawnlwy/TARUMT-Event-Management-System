import { Spinner } from 'react-bootstrap'

/** The one loading state every page shows while its first data arrives. */
export default function PageLoading() {
  return (
    <div className="app-loading" role="status" aria-live="polite">
      <Spinner animation="border" variant="light" />
      <span className="visually-hidden">Loading…</span>
    </div>
  )
}
