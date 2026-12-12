/**
 * Marks a check-in made after its session had started (past the grace
 * period the API reports). Amber like the other "needs a look" states,
 * never the check-in stamp itself, which stays reserved for "attended".
 */
export default function LateBadge({ children }) {
  return (
    <span className="late-badge">
      <i className="bi bi-alarm" aria-hidden="true" /> {children}
    </span>
  )
}
