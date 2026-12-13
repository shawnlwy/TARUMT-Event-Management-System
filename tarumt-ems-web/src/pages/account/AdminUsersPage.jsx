/**
 * Author: TAN LI JUN
 * Module: Module 1 - Account Management
 */

import { useEffect, useRef, useState } from 'react'

import { Link, Navigate, useNavigate } from 'react-router-dom'
import { useAuth } from '../../context/useAuth'

import { adminUserApi } from '../../api/adminUserApi'
import { getApiError } from '../../utils/apiError'

import PageHeader from '../../components/PageHeader'
import ProfileAvatar from '../../components/account/ProfileAvatar'
import UserDetailsModal from '../../components/account/UserDetailsModal'
import Skeleton from '../../components/ui/Skeleton'

import '../../styles/venue.css'
import '../../styles/admin-users.css'

const userColumns = [
  ['User', 'name_asc', 'name_desc'],
  ['University ID', 'university_id_asc', 'university_id_desc'],
  ['Role', 'role_asc', 'role_desc'],
  ['Status', 'status_asc', 'status_desc'],
]

const emptyFilters = { name: '', email: '', university_id: '', role: '', status: '' }

function AdminUsersTable() {
  const navigate = useNavigate()

  const [filters, setFilters] = useState(emptyFilters)
  const [sort, setSort] = useState('oldest')
  const [query, setQuery] = useState({ filters: emptyFilters, page: 1, sort: 'oldest' })
  const [users, setUsers] = useState([])
  const [pagination, setPagination] = useState(null)
  const [selectedUserId, setSelectedUserId] = useState(null)
  const [addingUser, setAddingUser] = useState(false)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const timerRef = useRef(null)
  const requestRef = useRef(null)

  useEffect(() => {
    return () => window.clearTimeout(timerRef.current)
  }, [])

  useEffect(() => {
    const controller = new AbortController()
    requestRef.current = controller

    async function loadUsers() {
      let correctingPage = false

      try {
        const response = await adminUserApi.getUsers(
          '',
          query.page,
          { ...query.filters, sort: query.sort },
          controller.signal,
        )

        if (controller.signal.aborted) return

        const data = response.data

        if (!Array.isArray(data?.data) || !Number.isInteger(data.last_page)) {
          throw new Error('Invalid user list response.')
        }

        if (query.page > data.last_page) {
          correctingPage = true
          setQuery({ ...query, page: Math.max(1, data.last_page) })
          return
        }

        setUsers(data.data)
        setPagination(data)
      } catch (error) {
        if (controller.signal.aborted) return

        const status = error.response?.status

        if (status === 401) {
          navigate('/login', { replace: true })
          return
        }

        if (status === 403) {
          navigate('/403', { replace: true })
          return
        }

        setUsers([])
        setPagination(null)
        setError(getApiError(error))
      } finally {
        if (!controller.signal.aborted && !correctingPage) {
          setLoading(false)
        }
      }
    }

    loadUsers()

    return () => controller.abort()
  }, [query, navigate])

  function prepareRequest() {
    window.clearTimeout(timerRef.current)
    requestRef.current?.abort()
    setLoading(true)
    setError('')
  }

  function applyQuery(page, nextFilters = filters, order = sort) {
    prepareRequest()
    setQuery({ filters: nextFilters, page, sort: order })
  }

  function changeFilter(field, value, debounce = false) {
    const nextFilters = { ...filters, [field]: value }
    setFilters(nextFilters)
    if (debounce) {
      prepareRequest()
      timerRef.current = window.setTimeout(() => applyQuery(1, nextFilters), 150)
    } else {
      applyQuery(1, nextFilters)
    }
  }

  function handleSearch(event) {
    event.preventDefault()
    applyQuery(1)
  }

  function handleClearSearch() {
    setFilters(emptyFilters)
    applyQuery(1, emptyFilters)
  }
  function refreshUsers() {
    applyQuery(query.page)
  }

  return (
    <div className="account-page admin-users-page">
      <PageHeader
        title="User Management"
        subtitle="Manage user accounts, roles and account status."
        actions={<>
          <button type="button" className="btn btn-brand btn-sm admin-users-add" onClick={() => setAddingUser(true)}>
            <i className="bi bi-plus-lg me-1" aria-hidden="true" /> Add User
          </button>
          <Link className="venue-overview-link" to="/admin/audit-logs">
            <i className="bi bi-clock-history me-1" aria-hidden="true" /> Audit Log
          </Link>
        </>}
      />

      <div className="venue-module">
        <section className="directory venue-filter-panel" aria-label="User Filters">
          <form className="fields filters admin-users-filter-grid" onSubmit={handleSearch}>
            {[
              ['name', 'Name'],
              ['email', 'Email'],
              ['university_id', 'University ID'],
            ].map(([field, label]) => (
              <label key={field}>{label}
                <input type="search" value={filters[field]} maxLength={150}
                  onChange={(event) => changeFilter(field, event.target.value, true)} />
              </label>
            ))}
                        <label>Role
              <select
                id="user-role-filter"
                value={filters.role}
                onChange={(event) => changeFilter('role', event.target.value)}
              >
                <option value="">All Roles</option>
                <option value="admin">Admin</option>
                <option value="member">Member</option>
                <option value="organizer">Organizer</option>
              </select>
            </label>
            <label>Status
              <select
                id="user-status-filter"
                value={filters.status}
                onChange={(event) => changeFilter('status', event.target.value)}
              >
                <option value="">All Statuses</option>
                <option value="active">Active</option>
                <option value="inactive">Inactive</option>
                <option value="suspended">Suspended</option>
                <option value="archived">Archived</option>
              </select>
            </label>
            <button type="button" className="subtle" onClick={handleClearSearch}>Clear Filters</button>
          </form>
        </section>

        <section className="directory" aria-label="User List">
          {error && (
            <div className="auth-error" role="alert">
              {error}
            </div>
          )}

          {loading && !pagination ? (
            <Skeleton label="Loading users..." rows={5} />
          ) : error ? null : users.length === 0 ? (
            <div className="empty">
              <h3>{loading ? 'Updating results...' : 'No users found'}</h3>

              <p>
                {loading ? 'Searching users.' : 'Try another keyword or clear the filters.'}
              </p>
            </div>
          ) : (
            <div className="table-wrap" aria-busy={loading}>
              <table className="venue-table">
                <thead>
                  <tr>
                    {userColumns.map(([label, ascending, descending]) => {
                      const direction = sort === ascending ? 'ascending' : sort === descending ? 'descending' : undefined
                      const icon = direction === 'ascending' ? 'arrow-up' : direction === 'descending' ? 'arrow-down' : 'arrow-down-up'
                      return <th key={label} scope="col" aria-sort={direction}>
                        <button className="venue-sort" type="button" aria-label={`Sort by ${label}`} onClick={() => {
                          const next = direction === 'ascending' ? descending : ascending
                          setSort(next)
                          applyQuery(1, filters, next)
                        }}>
                          {label}<i className={`bi bi-${icon}`} aria-hidden="true" />
                        </button>
                      </th>
                    })}
                    <th>Actions</th>
                  </tr>
                </thead>

                <tbody>
                  {users.map((user) => (
                    <tr key={user.id}>
                      <td>
                        <div className="table-user">
                          <div className="table-avatar">
                            <ProfileAvatar user={user} admin />
                          </div>

                          <div>
                            <strong>{user.full_name}</strong>
                            <small>{user.email}</small>
                          </div>
                        </div>
                      </td>

                      <td>{user.university_id}</td>

                      <td>
                        <span className="role-badge">{user.role?.name}</span>
                      </td>

                      <td>
                        <span className={`status-badge ${user.archived_at ? 'archived' : user.status}`}>
                          {user.archived_at ? 'archived' : user.status}
                        </span>
                      </td>

                      <td><div className="venue-row-actions">
                        <button
                          type="button"
                          title="View Details"
                          aria-label={"View details for " + user.full_name}
                          disabled={loading}
                          onClick={() => setSelectedUserId(user.id)}
                        >
                          <i className="bi bi-eye" aria-hidden="true" />
                        </button>
                      </div></td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}

          {pagination && !error && (
            <div className="venue-pagination">
              <p>
                Showing {pagination.from ?? 0}–{pagination.to ?? 0} of{' '}
                {pagination.total} users
              </p>

              <div className="pagination-buttons">
                <button
                  type="button"
                  disabled={loading || pagination.current_page <= 1}
                  onClick={() => applyQuery(pagination.current_page - 1)}
                >
                  Previous
                </button>

                <span className="pagination-current">
                  {pagination.current_page} / {pagination.last_page}
                </span>

                <button
                  type="button"
                  disabled={loading || pagination.current_page >= pagination.last_page}
                  onClick={() => applyQuery(pagination.current_page + 1)}
                >
                  Next
                </button>
              </div>
            </div>
          )}
        </section>
      </div>

      {addingUser && (
        <UserDetailsModal key="create" userId={null} onClose={() => setAddingUser(false)} onUpdated={refreshUsers} />
      )}
      {selectedUserId !== null && (
        <UserDetailsModal
          key={selectedUserId}
          userId={selectedUserId}
          onClose={() => setSelectedUserId(null)}
          onUpdated={refreshUsers}
        />
      )}
    </div>
  )
}

function AdminUsersPage() {
  const { role } = useAuth()

  if (role !== 'admin') {
    return <Navigate to="/403" replace />
  }

  return <AdminUsersTable />
}

export default AdminUsersPage
