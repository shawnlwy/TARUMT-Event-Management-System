/**
 * Author: TAN LI JUN
 * Module: Module 1 - Account Management
 */

import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import PageHeader from '../../components/PageHeader'
import { adminUserApi } from '../../api/adminUserApi'
import { getApiError } from '../../utils/apiError'
import Skeleton from '../../components/ui/Skeleton'
import '../../styles/admin-users.css'

const actions = {
  role_changed: 'Role changed',
  status_changed: 'Status changed',
  password_changed: 'Password changed',
  password_reset: 'Password reset',
  user_created: 'User created',
  profile_updated: 'Profile updated',
  user_archived: 'User archived',
  user_restored: 'User restored',
}

const columns = [
  ['created_at', 'Date & Time (MYT)'],
  ['actor', 'Actor'],
  ['target', 'Target User'],
  ['action', 'Action'],
  ['old_value', 'Previous'],
  ['new_value', 'New'],
]

const dateFormat = new Intl.DateTimeFormat('en-MY', {
  dateStyle: 'medium',
  timeStyle: 'medium',
  timeZone: 'Asia/Kuala_Lumpur',
})

function AccountAuditLogsPage() {
  const [query, setQuery] = useState({ page: 1, action: '', sort: { field: 'created_at', direction: 'desc' } })
  const [result, setResult] = useState(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')

  useEffect(() => {
    const controller = new AbortController()
    async function loadLogs() {
      try {
        const { data } = await adminUserApi.getAuditLogs(query.page, query.action, controller.signal, query.sort)
        if (controller.signal.aborted) return
        if (!Array.isArray(data?.data) || !Number.isInteger(data.last_page)) {
          throw new Error('Invalid audit log response.')
        }
        setResult(data)
      } catch (error) {
        if (controller.signal.aborted) return
        setResult(null)
        setError(getApiError(error))
      } finally {
        if (!controller.signal.aborted) setLoading(false)
      }
    }
    loadLogs()
    return () => controller.abort()
  }, [query])

  function load(page, action = query.action, sort = query.sort) {
    setLoading(true)
    setError('')
    setResult(null)
    setQuery({ page, action, sort })
  }

  return (
    <div className="account-page admin-users-page">
      <PageHeader
        title="Audit Log"
        subtitle="Review account management and security changes."
        actions={<Link className="venue-overview-link" to="/admin/users">Back to User Management</Link>}
      />
      <section className="account-card">
        <div className="admin-users-toolbar">
          <div>
            <h2>Account Activity</h2>
            <p role="status">{loading ? 'Loading records...' : result ? `${result.total} record(s) found` : 'Account activity history'}</p>
          </div>
          <div className="admin-toolbar-actions audit-toolbar-actions">
            <button type="button" className="account-button secondary audit-refresh" aria-label="Refresh audit log" title="Refresh audit log"
              disabled={loading} onClick={() => load(1)}>
              <i className="bi bi-arrow-clockwise" aria-hidden="true" />
            </button>
            <div className="user-filter">
              <select aria-label="Filter by action" value={query.action} onChange={(event) => load(1, event.target.value)}>
                <option value="">All Actions</option>
                {Object.entries(actions).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
              </select>
            </div>
          </div>
        </div>
        {error && <div className="auth-error" role="alert">{error}</div>}
        {loading ? <Skeleton label="Loading audit logs..." rows={5} /> : result && !error ? (
          <div className="users-table-wrapper">
            <table className="users-table">
              <thead><tr>
                {columns.map(([field, label]) => {
                  const active = query.sort.field === field
                  const ascending = query.sort.direction === 'asc'
                  const icon = active ? (ascending ? 'arrow-up' : 'arrow-down') : 'arrow-down-up'
                  return <th key={field} scope="col" aria-sort={active ? (ascending ? 'ascending' : 'descending') : undefined}>
                    <button className="audit-sort" type="button" aria-label={`Sort by ${label}`}
                      onClick={() => load(1, query.action, { field, direction: active && ascending ? 'desc' : 'asc' })}>
                      {label}<i className={`bi bi-${icon}`} aria-hidden="true" />
                    </button>
                  </th>
                })}
              </tr></thead>
              <tbody>
                {result.data.length ? result.data.map((log) => (
                  <tr key={log.id}>
                    <td>{dateFormat.format(new Date(log.created_at))}</td>
                    <td>{log.actor?.full_name ?? 'Unknown user'} (#{log.actor_id})</td>
                    <td>{log.target?.full_name ?? 'Unknown user'} (#{log.target_user_id})</td>
                    <td>{actions[log.action] ?? log.action}</td>
                    <td>{log.old_value ?? '—'}</td>
                    <td>{log.new_value ?? '—'}</td>
                  </tr>
                )) : <tr><td colSpan={columns.length}>No audit records found.</td></tr>}
              </tbody>
            </table>
          </div>
        ) : null}
        {result && !loading && (
          <div className="users-pagination">
            <span>Showing {result.from ?? 0}–{result.to ?? 0} of {result.total} records</span>
            <div className="pagination-buttons">
              <button type="button" className="account-button secondary" disabled={result.current_page <= 1} onClick={() => load(result.current_page - 1)}>Previous</button>
              <span className="pagination-current">{result.current_page} / {result.last_page}</span>
              <button type="button" className="account-button secondary" disabled={result.current_page >= result.last_page} onClick={() => load(result.current_page + 1)}>Next</button>
            </div>
          </div>
        )}
      </section>
    </div>
  )
}

export default AccountAuditLogsPage
