/**
 * Author: LIM WEI YANG
 * Module: Module 3 - Venue & Floorplan Management
 */

import { useEffect, useState } from 'react'
import api, { getErrorMessage } from '../api/client'
import { formatDateTime } from '../lib/format'
import VenuePagination from './VenuePagination'

const statusLabel = (status) => status.replaceAll('_', ' ').replace(/\b\w/g, (letter) => letter.toUpperCase())

export default function VenueStatusHistory({ endpoint }) {
  const [page, setPage] = useState(1)
  const [pageSize, setPageSize] = useState(10)
  const [result, setResult] = useState(null)
  const [error, setError] = useState(null)

  useEffect(() => {
    const controller = new AbortController()
    api.get(endpoint, {
      params: { page, per_page: pageSize },
      signal: controller.signal,
    }).then(({ data }) => setResult(data)).catch((failure) => {
      if (!controller.signal.aborted) setError(getErrorMessage(failure, 'Status history could not be loaded.'))
    })
    return () => controller.abort()
  }, [endpoint, page, pageSize])

  const visible = result?.current_page === page && result?.per_page === pageSize ? result : null

  return (
    <section className="directory" aria-label="Status History">
      <div className="table-wrap">
        <table className="venue-table">
          <thead><tr>
            <th scope="col">Previous Status</th>
            <th scope="col">New Status</th>
            <th scope="col">Changed By</th>
            <th scope="col">Changed At</th>
            <th scope="col">Remarks</th>
          </tr></thead>
          <tbody>
            {!error && visible?.data.length ? visible.data.map((entry) => (
              <tr key={entry.id}>
                <td>{statusLabel(entry.previous_status)}</td>
                <td className="venue-status-text">{statusLabel(entry.new_status)}</td>
                <td>{entry.actor_name || 'System'}</td>
                <td><time dateTime={entry.created_at}>{formatDateTime(entry.created_at)}</time></td>
                <td>{entry.remarks || '—'}</td>
              </tr>
            )) : <tr><td colSpan={5} className="booking-empty">
              {error || (visible ? 'No status changes recorded.' : 'Loading status history…')}
            </td></tr>}
          </tbody>
        </table>
      </div>
      {result?.total > 0 && <VenuePagination label="Status History Pagination"
        page={result.current_page} lastPage={result.last_page} pageSize={result.per_page}
        firstRecord={(result.from ?? 1) - 1} visibleCount={result.data.length} total={result.total}
        onSizeChange={(size) => { setError(null); setPageSize(size); setPage(1) }}
        onPageChange={(next) => { setError(null); setPage(next) }} />}
    </section>
  )
}
