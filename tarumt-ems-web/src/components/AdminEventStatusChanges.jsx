/**
 * Author: CHEE CHUUN MUN
 * Module: Module 2 - Event Planning and Approval
 */

import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import api, { getErrorMessage } from '../api/client'
import { formatDateTime } from '../lib/format'
import VenuePagination from './VenuePagination'

const columns = ['Event Name', 'Previous Status', 'New Status', 'Changed By', 'Changed At', 'Remarks']
const statusLabel = (status) => status.replaceAll('_', ' ').replace(/\b\w/g, (letter) => letter.toUpperCase())

export default function AdminEventStatusChanges() {
  const [page, setPage] = useState(1)
  const [pageSize, setPageSize] = useState(10)
  const [result, setResult] = useState(null)
  const [error, setError] = useState('')

  useEffect(() => {
    const controller = new AbortController()
    api.get('/admin/events/status-changes', {
      params: { page, per_page: pageSize },
      signal: controller.signal,
    }).then(({ data }) => setResult(data)).catch((failure) => {
      if (!controller.signal.aborted) setError(getErrorMessage(failure))
    })
    return () => controller.abort()
  }, [page, pageSize])

  return (
    <section className="directory" aria-label="Event Status Changes">
      <div className="table-wrap">
        <table className="venue-table">
          <thead><tr>{columns.map((column) => <th key={column} scope="col">{column}</th>)}</tr></thead>
          <tbody>{!error && result?.data.length ? result.data.map((change) => {
            const title = change.event_title || 'Untitled Event'
            return (
              <tr key={change.id}>
                <td className="venue-name">{change.event_id ? <Link to={`/admin/events/${change.event_id}`}>{title}</Link> : title}</td>
                <td><span className="status">{statusLabel(change.previous_status)}</span></td>
                <td><span className="status">{statusLabel(change.new_status)}</span></td>
                <td>{change.actor_name || 'System'}</td>
                <td>{formatDateTime(change.created_at)}</td>
                <td>{change.remarks || '—'}</td>
              </tr>
            )
          }) : <tr><td className="booking-empty" colSpan={columns.length}>
            {error || (result ? 'No event status changes recorded.' : 'Loading event status changes…')}
          </td></tr>}</tbody>
        </table>
      </div>
      {result?.total > 0 && <VenuePagination label="Event Status Changes Pagination"
        page={result.current_page} lastPage={result.last_page} pageSize={result.per_page}
        firstRecord={(result.current_page - 1) * result.per_page} visibleCount={result.data.length}
        total={result.total} onSizeChange={(size) => { setError(''); setPageSize(size); setPage(1) }} onPageChange={(nextPage) => { setError(''); setPage(nextPage) }} />}
    </section>
  )
}
