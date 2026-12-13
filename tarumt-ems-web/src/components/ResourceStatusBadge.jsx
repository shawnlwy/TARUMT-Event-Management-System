/**
 * Author: CHEE CHUUN MUN
 * Module: Module 2 - Event Planning and Approval
 */

import { Badge } from 'react-bootstrap'
import { ALLOCATION_STATUSES } from '../lib/resourceAllocationFlow'

export default function ResourceStatusBadge({ status }) {
  const info = ALLOCATION_STATUSES[status] ?? { label: status, tone: 'secondary' }

  return (
    <Badge className="event-status-badge" bg={info.tone} text={info.tone === 'warning' ? 'dark' : undefined} pill>
      {info.label}
    </Badge>
  )
}
