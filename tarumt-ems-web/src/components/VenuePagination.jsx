/**
 * Author: LIM WEI YANG
 * Module: Module 3 - Venue & Floorplan Management
 */

const pageSizes = [5, 10, 25, 50]

export default function VenuePagination({ label, page, lastPage, pageSize, firstRecord, visibleCount, total, onSizeChange, onPageChange }) {
  return (
    <nav className="venue-pagination" aria-label={label}>
      <p aria-live="polite">Showing {firstRecord + 1}–{firstRecord + visibleCount} of {total}</p>
      <label>Rows per Page
        <select value={pageSize} onChange={(event) => {
          onSizeChange(Number(event.target.value))
          onPageChange(1)
        }}>
          {pageSizes.map((size) => <option key={size} value={size}>{size}</option>)}
        </select>
      </label>
      <label>Page
        <input key={page} type="text" inputMode="numeric" defaultValue={page}
          onKeyDown={(event) => {
            if (event.key === 'Enter') event.currentTarget.blur()
          }}
          onBlur={(event) => {
            const input = event.currentTarget
            const entered = Number(input.value)
            if (Number.isInteger(entered) && entered >= 1 && entered <= lastPage) {
              onPageChange(entered)
              input.value = entered
            } else {
              input.value = page
            }
          }}
        />
        <span>of {lastPage}</span>
      </label>
    </nav>
  )
}
