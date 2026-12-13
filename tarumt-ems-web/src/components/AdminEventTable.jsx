/**
 * Author: CHEE CHUUN MUN
 * Module: Module 2 - Event Planning and Approval
 */

import { useState } from 'react'
import VenuePagination from './VenuePagination'

const collator = new Intl.Collator(undefined, { numeric: true, sensitivity: 'base' })

export default function AdminEventTable({ label, rows, columns, actions }) {
  const [sort, setSort] = useState(null)
  const [pageSize, setPageSize] = useState(10)
  const [requestedPage, setRequestedPage] = useState(1)
  const sorted = sort ? rows.toSorted((left, right) => {
    const a = sort.value(left)
    const b = sort.value(right)
    if (a == null || a === '') return b == null || b === '' ? left.id - right.id : 1
    if (b == null || b === '') return -1
    const comparison = typeof a === 'number' ? a - b : collator.compare(a, b)
    return (sort.direction === 'ascending' ? comparison : -comparison) || left.id - right.id
  }) : rows
  const lastPage = Math.max(1, Math.ceil(sorted.length / pageSize))
  const page = Math.min(requestedPage, lastPage)
  const firstRecord = (page - 1) * pageSize
  const visible = sorted.slice(firstRecord, firstRecord + pageSize)

  return (
    <section className="directory" aria-label={label}>
      <div className="table-wrap">
        <table className="venue-table">
          <thead><tr>
            {columns.map(({ label, value }) => {
              const active = sort?.label === label
              const direction = active ? sort.direction : undefined
              const icon = active ? (direction === 'ascending' ? 'arrow-up' : 'arrow-down') : 'arrow-down-up'
              return <th key={label} scope="col" aria-sort={direction}>
                <button type="button" className="venue-sort" aria-label={`Sort by ${label}`} onClick={() => {
                  setSort({ label, value, direction: direction === 'ascending' ? 'descending' : 'ascending' })
                  setRequestedPage(1)
                }}>{label}<i className={`bi bi-${icon}`} aria-hidden="true" /></button>
              </th>
            })}
            {actions && <th scope="col">Actions</th>}
          </tr></thead>
          <tbody>{visible.length ? visible.map((row) => (
            <tr key={row.id}>
              {columns.map((column) => <td key={column.label} className={column.className}>
                {column.render ? column.render(row) : (column.value(row) ?? '—')}
              </td>)}
              {actions && <td><div className="venue-row-actions">{actions(row)}</div></td>}
            </tr>
          )) : <tr><td className="booking-empty" colSpan={columns.length + (actions ? 1 : 0)}>No matching records.</td></tr>}</tbody>
        </table>
      </div>
      {visible.length > 0 && <VenuePagination label={label + ' Pagination'} page={page} lastPage={lastPage} pageSize={pageSize}
        firstRecord={firstRecord} visibleCount={visible.length} total={sorted.length}
        onSizeChange={setPageSize} onPageChange={setRequestedPage} />}
    </section>
  )
}
