/**
 * Module 4 - Event Registration & Attendance Management
 * Author:   Wee Jun Ze
 * Function: 2.1 Event Browsing & Registration
 *           2.5 Participant & Capacity Management
 * Purpose:  Shows the active filters (each removable) and the result count.
 */

import { Button } from 'react-bootstrap'

/**
 * The filters currently narrowing a list, each removable on its own, plus
 * the result count — so it's always clear *why* the list looks the way it
 * does, and one click gets back to everything.
 */
export default function AppliedFilters({ chips, onClearAll, count, total, noun = 'result' }) {
  const plural = (n) => `${n} ${noun}${n === 1 ? '' : 's'}`
  return (
    <div className="applied-filters" aria-live="polite">
      <span className="text-secondary small">
        {chips.length > 0 ? `${plural(count)} of ${total}` : plural(total)}
      </span>
      {chips.map((c) => (
        <button key={c.key} type="button" className="filter-chip" onClick={c.onRemove} aria-label={`Remove filter: ${c.label}`}>
          {c.label} <i className="bi bi-x" aria-hidden="true" />
        </button>
      ))}
      {chips.length > 1 && (
        <Button variant="link" size="sm" className="p-0" onClick={onClearAll}>Clear all</Button>
      )}
    </div>
  )
}
