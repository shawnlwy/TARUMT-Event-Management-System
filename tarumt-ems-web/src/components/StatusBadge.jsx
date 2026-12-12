import { Badge } from 'react-bootstrap'

const VARIANTS = {
  registered: { bg: 'success', label: 'Confirmed', icon: 'bi-check-circle' },
  waitlisted: { bg: 'warning', label: 'In the queue', icon: 'bi-hourglass-split' },
  cancelled: { bg: 'danger', label: 'Cancelled', icon: 'bi-x-circle' },
}

export default function StatusBadge({ status, position }) {
  const v = VARIANTS[status] ?? { bg: 'secondary', label: status, icon: 'bi-question-circle' }

  return (
    <Badge bg={v.bg} pill>
      <i className={`bi ${v.icon} me-1`} />
      {v.label}
      {status === 'waitlisted' && position ? ` · #${position}` : ''}
    </Badge>
  )
}
