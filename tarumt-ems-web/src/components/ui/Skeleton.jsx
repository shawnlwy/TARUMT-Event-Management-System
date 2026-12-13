/**
 * Contributors: TAN LI JUN
 */

function Skeleton({ label = 'Loading...', rows = 3 }) {
  return (
    <div className="ui-skeleton" role="status" aria-busy="true">
      <span>{label}</span>
      <div className="ui-skeleton-lines" aria-hidden="true">
        {Array.from({ length: rows }, (_, index) => (
          <div className="ui-skeleton-line" key={index} />
        ))}
      </div>
    </div>
  )
}

export default Skeleton
