const STATUS_STYLES = {
  draft: 'badge-slate',
  pending_approval: 'badge-amber',
  revision_requested: 'badge-indigo',
  approved: 'badge-blue',
  published: 'badge-green',
  completed: 'badge-slate',
  suspended: 'badge-red',
  cancelled: 'badge-red',
  pending: 'badge-amber',
  rejected: 'badge-red',
  collected: 'badge-blue',
  returned_pending: 'badge-indigo',
  returned: 'badge-green',
  missing_pending: 'badge-amber',
  missing: 'badge-red',
  withdrawn: 'badge-slate',
  revoked: 'badge-red',
  available: 'badge-green',
  maintenance: 'badge-amber',
  retired: 'badge-slate',
}

export default function StatusBadge({ status }) {
  if (!status) return null
  const cls = STATUS_STYLES[status] || 'badge-slate'
  return <span className={`badge ${cls}`}>{status.replaceAll('_', ' ')}</span>
}
