/**
 * What a list shows when it has nothing to show: say why in one line, and
 * offer the next step when there is one. Used for "nothing yet" and for
 * "no matches for these filters" alike, so both look the same everywhere.
 */
export default function EmptyState({ children, action, compact = false }) {
  return (
    <div className={`panel empty-state ${compact ? 'compact' : ''}`}>
      <p className="mb-0">{children}</p>
      {action && <div className="mt-3">{action}</div>}
    </div>
  )
}
