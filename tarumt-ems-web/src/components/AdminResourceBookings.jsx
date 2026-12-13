/**
 * Author: CHEE CHUUN MUN
 * Module: Module 2 - Event Planning and Approval
 */

import { useMemo, useState } from 'react'
import api, { formatDateTime, getErrorMessage } from '../api/client'
import { useUi } from '../context/useUi'
import {
  ALLOCATION_STATUSES,
  STATUS_ORDER,
  adminActions,
  approvedQuantity,
  clampReturned,
  organizerReport,
  reportedReturned,
} from '../lib/resourceAllocationFlow'
import ResourceStatusBadge from './ResourceStatusBadge'
import VenuePagination from './VenuePagination'
import '../styles/resource-flow.css'

const OPEN_FILTER = 'open'
const ALL_FILTER = 'all'
const CONFIRM_FILTER = 'confirm'

// Each row: an allocation plus { event: { id, title, status, organizer } }.
export default function AdminResourceBookings({ allocations, resources, onChanged, notify }) {
  const { confirm } = useUi()
  const [resourceFilter, setResourceFilter] = useState('')
  const [statusFilter, setStatusFilter] = useState(OPEN_FILTER)
  const [search, setSearch] = useState('')
  const [inputs, setInputs] = useState({})
  const [busyId, setBusyId] = useState(null)
  const [error, setError] = useState('')
  const [pageSize, setPageSize] = useState(10)
  const [requestedPage, setRequestedPage] = useState(1)

  const rows = useMemo(() => {
    const term = search.trim().toLowerCase()
    return allocations
      .filter((a) => !resourceFilter || String(a.resource_id) === resourceFilter)
      .filter((a) => {
        if (statusFilter === ALL_FILTER) return true
        if (statusFilter === OPEN_FILTER) return ['pending', 'approved', 'collected', 'returned_pending', 'missing_pending', 'missing'].includes(a.status)
        if (statusFilter === CONFIRM_FILTER) return ['returned_pending', 'missing_pending'].includes(a.status)
        return a.status === statusFilter
      })
      .filter((a) => !term || (a.event?.title ?? '').toLowerCase().includes(term) || (a.resource?.name ?? '').toLowerCase().includes(term))
      .sort((a, b) => {
        const order = STATUS_ORDER.indexOf(a.status) - STATUS_ORDER.indexOf(b.status)
        return order || new Date(a.start_datetime) - new Date(b.start_datetime) || a.id - b.id
      })
  }, [allocations, resourceFilter, statusFilter, search])

  const lastPage = Math.max(1, Math.ceil(rows.length / pageSize))
  const page = Math.min(requestedPage, lastPage)
  const firstRecord = (page - 1) * pageSize
  const pageRows = rows.slice(firstRecord, firstRecord + pageSize)

  const setInput = (id, key, value) => setInputs((current) => ({ ...current, [id]: { ...current[id], [key]: value } }))

  const review = async (allocation, payload, message) => {
    setBusyId(allocation.id)
    setError('')
    try {
      await api.patch(`/admin/resource-allocations/${allocation.id}/review`, payload)
      notify?.(message)
      // Drop the typed quantity so the next state starts from the server's figures.
      setInputs((current) => {
        const next = { ...current }
        delete next[allocation.id]
        return next
      })
      await onChanged()
    } catch (err) {
      setError(getErrorMessage(err, 'Could not update this allocation.'))
    } finally {
      setBusyId(null)
    }
  }

  const approve = (allocation) => {
    const quantity = Math.max(1, Math.min(allocation.quantity_requested, Math.floor(Number(inputs[allocation.id]?.approve ?? allocation.quantity_requested))))
    return review(allocation, { status: 'approved', quantity_approved: quantity }, `Approved ${quantity} of ${allocation.quantity_requested}.`)
  }

  const reject = async (allocation) => {
    const accepted = await confirm({
      title: 'Reject resource request',
      message: `Reject ${allocation.quantity_requested} × ${allocation.resource?.name ?? 'resource'} for ${allocation.event?.title ?? 'this event'}?`,
      confirmLabel: 'Reject',
      danger: true,
    })
    if (!accepted) return
    review(allocation, { status: 'rejected' }, 'Request rejected.')
  }

  const collect = (allocation) => review(allocation, { status: 'collected' }, 'Marked as collected.')

  const returnQuantity = (allocation) => clampReturned(allocation, inputs[allocation.id]?.returned ?? reportedReturned(allocation))

  // One step for a whole return: the returned count is what the admin confirms,
  // and anything not returned is recorded as missing in the same request.
  const recordReturn = (allocation) => {
    const approved = approvedQuantity(allocation)
    const returned = returnQuantity(allocation)
    const missing = approved - returned
    return review(
      allocation,
      { status: 'returned', quantity_returned: returned, quantity_missing: missing },
      missing > 0 ? `Recorded ${returned} returned and ${missing} missing.` : 'Return confirmed: all items are back.',
    )
  }

  const renderActions = (allocation) => {
    const actions = adminActions(allocation)
    if (!actions.length) return <span className="muted">Waiting on organizer</span>
    const busy = busyId === allocation.id
    const approved = approvedQuantity(allocation)
    const returned = returnQuantity(allocation)
    const missing = approved - returned
    const report = organizerReport(allocation)

    return (
      <div className="resource-action-stack">
        {actions.includes('approve') && (
          <div className="resource-inline-row">
            <input
              type="number"
              min="1"
              max={allocation.quantity_requested}
              aria-label={`Approved quantity for ${allocation.resource?.name ?? 'resource'}`}
              value={inputs[allocation.id]?.approve ?? allocation.quantity_requested}
              onChange={(e) => setInput(allocation.id, 'approve', e.target.value)}
            />
            <button className="btn btn-success btn-sm" disabled={busy} onClick={() => approve(allocation)}>Approve</button>
            <button className="btn btn-danger btn-sm" disabled={busy} onClick={() => reject(allocation)}>Reject</button>
          </div>
        )}
        {actions.includes('collect') && (
          <button className="btn btn-primary btn-sm" disabled={busy} onClick={() => collect(allocation)}>Mark collected</button>
        )}
        {actions.includes('record') && (
          <div className="resource-action-stack">
            {report && <span className="muted resource-hint">{report}</span>}
            <div className="resource-inline-row">
              <label className="muted resource-hint">
                Returned{' '}
                <input
                  type="number"
                  min="0"
                  max={approved}
                  aria-label={`Returned quantity for ${allocation.resource?.name ?? 'resource'}`}
                  value={inputs[allocation.id]?.returned ?? reportedReturned(allocation)}
                  onChange={(e) => setInput(allocation.id, 'returned', e.target.value)}
                  onBlur={(e) => setInput(allocation.id, 'returned', clampReturned(allocation, e.target.value))}
                />
              </label>
              <span className="muted resource-hint">of {approved}</span>
            </div>
            <button
              className={`btn btn-sm ${missing > 0 ? 'btn-warning' : 'btn-success'}`}
              disabled={busy}
              onClick={() => recordReturn(allocation)}
            >
              {missing > 0 ? `Confirm ${returned} returned, ${missing} missing` : 'Confirm all returned'}
            </button>
          </div>
        )}
      </div>
    )
  }

  const stageCounts = useMemo(() => {
    const count = (...statuses) => allocations.filter((a) => statuses.includes(a.status)).length
    return [
      ['pending', 'Needs approval', count('pending')],
      ['approved', 'To be collected', count('approved')],
      ['collected', 'With organizer', count('collected')],
      ['confirm', 'Needs confirmation', count('returned_pending', 'missing_pending')],
    ]
  }, [allocations])

  const pickStage = (value) => {
    setStatusFilter(value)
    setRequestedPage(1)
  }

  return (
    <div>
      <div className="resource-summary" aria-label="Booking stages">
        {stageCounts.map(([value, label, total]) => (
          <button key={value} type="button" className="resource-summary-chip" aria-pressed={statusFilter === value}
            onClick={() => pickStage(value)} style={{ cursor: 'pointer' }}>
            {label}<strong>{total}</strong>
          </button>
        ))}
      </div>
      <div className="resource-inline-row" style={{ marginBottom: '0.75rem' }}>
        <label className="resource-inline-row">
          <span className="muted">Resource</span>
          <select value={resourceFilter} onChange={(e) => { setResourceFilter(e.target.value); setRequestedPage(1) }}>
            <option value="">All resources</option>
            {resources.map((resource) => <option key={resource.id} value={String(resource.id)}>{resource.name}</option>)}
          </select>
        </label>
        <label className="resource-inline-row">
          <span className="muted">Status</span>
          <select value={statusFilter} onChange={(e) => { setStatusFilter(e.target.value); setRequestedPage(1) }}>
            <option value={OPEN_FILTER}>Open (needs action or in use)</option>
            <option value={ALL_FILTER}>All statuses</option>
            <option value={CONFIRM_FILTER}>Needs confirmation</option>
            {STATUS_ORDER.map((status) => <option key={status} value={status}>{ALLOCATION_STATUSES[status].label}</option>)}
          </select>
        </label>
        <label className="resource-inline-row">
          <span className="muted">Event</span>
          <input type="search" value={search} onChange={(e) => { setSearch(e.target.value); setRequestedPage(1) }} />
        </label>
      </div>

      {error && <div className="alert alert-error" role="alert">{error}</div>}

      {allocations.length === 0 ? (
        <p className="list-message">No resource bookings have been made yet.</p>
      ) : rows.length === 0 ? (
        <p className="list-message">No bookings match these filters.</p>
      ) : (
        <>
          <div className="table-wrap">
            <table className="venue-table">
              <thead>
                <tr>
                  <th scope="col">Event</th>
                  <th scope="col">Resource</th>
                  <th scope="col">Window</th>
                  <th scope="col">Requested / Approved</th>
                  <th scope="col">Status &amp; next step</th>
                  <th scope="col">Returns</th>
                  <th scope="col">Actions</th>
                </tr>
              </thead>
              <tbody>
                {pageRows.map((allocation) => (
                  <tr key={allocation.id}>
                    <td>
                      <strong>{allocation.event?.title ?? `Event #${allocation.event_id}`}</strong>
                      <div className="muted resource-hint">{allocation.event?.organizer ?? '—'}</div>
                    </td>
                    <td>{allocation.resource?.name ?? `Resource #${allocation.resource_id}`}</td>
                    <td className="muted">{formatDateTime(allocation.start_datetime)} → {formatDateTime(allocation.end_datetime)}</td>
                    <td>{allocation.quantity_requested} / {allocation.quantity_approved ?? '—'}</td>
                    <td>
                      <ResourceStatusBadge status={allocation.status} />
                      <span className="muted resource-next-step">
                        {ALLOCATION_STATUSES[allocation.status]?.adminNext}
                      </span>
                    </td>
                    <td className="muted">
                      {allocation.quantity_returned || allocation.quantity_missing
                        ? <>Returned {allocation.quantity_returned} · Missing {allocation.quantity_missing}</>
                        : '—'}
                    </td>
                    <td>{renderActions(allocation)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <VenuePagination
            label="Booking Pagination"
            page={page}
            lastPage={lastPage}
            pageSize={pageSize}
            firstRecord={firstRecord}
            visibleCount={pageRows.length}
            total={rows.length}
            onSizeChange={setPageSize}
            onPageChange={setRequestedPage}
          />
        </>
      )}
    </div>
  )
}
