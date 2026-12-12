import { useEffect, useState } from 'react'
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

const dateFormat = new Intl.DateTimeFormat('en-MY', {
  dateStyle: 'medium',
  timeStyle: 'medium',
  timeZone: 'Asia/Kuala_Lumpur',
})

function AccountAuditLogsPage() {
  const [query, setQuery] = useState({ page: 1, action: '' })
  const [result, setResult] = useState(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')

  useEffect(() => {
    const controller = new AbortController()
    async function loadLogs() {
      try {
        const { data } = await adminUserApi.getAuditLogs(query.page, query.action, controller.signal)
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

  function load(page, action = query.action) {
    setLoading(true)
    setError('')
    setResult(null)
    setQuery({ page, action })
  }

  return (
    <div className="account-page admin-users-page">
      <div className="account-page-heading">
        <h1>Audit Log</h1>
        <p>Review account management and security changes.</p>
      </div>
      <section className="account-card">
        <div className="admin-users-toolbar">
          <div>
            <h2>Account Activity</h2>
            <p role="status">{loading ? 'Loading records...' : result ? `${result.total} record(s) found` : 'Account activity history'}</p>
          </div>
          <button type="button" className="account-button secondary" disabled={loading} onClick={() => load(1)}>Refresh</button>
        </div>
        <div className="user-filters">
          <div className="user-filter">
            <label htmlFor="audit-action">Action</label>
            <select id="audit-action" value={query.action} onChange={(event) => load(1, event.target.value)}>
              <option value="">All actions</option>
              {Object.entries(actions).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
            </select>
          </div>
        </div>
        {error && <div className="auth-error" role="alert">{error}</div>}
        {loading ? <Skeleton label="Loading audit logs..." rows={5} /> : result?.data.length ? (
          <div className="users-table-wrapper">
            <table className="users-table">
              <thead><tr><th>Date &amp; Time (MYT)</th><th>Actor</th><th>Target User</th><th>Action</th><th>Previous</th><th>New</th></tr></thead>
              <tbody>
                {result.data.map((log) => (
                  <tr key={log.id}>
                    <td>{dateFormat.format(new Date(log.created_at))}</td>
                    <td>{log.actor?.full_name ?? 'Unknown user'} (#{log.actor_id})</td>
                    <td>{log.target?.full_name ?? 'Unknown user'} (#{log.target_user_id})</td>
                    <td>{actions[log.action] ?? log.action}</td>
                    <td>{log.old_value ?? '—'}</td>
                    <td>{log.new_value ?? '—'}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : !error && <div className="users-empty"><h3>No audit records found</h3><p>Account changes will appear here.</p></div>}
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
