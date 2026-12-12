import { useEffect, useRef, useState } from 'react'

import { Navigate, useNavigate } from 'react-router-dom'
import { useAuth } from '../../context/useAuth'

import { adminUserApi } from '../../api/adminUserApi'
import { getApiError } from '../../utils/apiError'

import UserDetailsModal from '../../components/account/UserDetailsModal'
import Skeleton from '../../components/ui/Skeleton'

import '../../styles/admin-users.css'

function AdminUsersTable() {
  const navigate = useNavigate()

  const [search, setSearch] = useState('')
  const [roleFilter, setRoleFilter] = useState('')
  const [statusFilter, setStatusFilter] = useState('')
  const [sort, setSort] = useState('oldest')

  const [query, setQuery] = useState({
    search: '',
    page: 1,
    role: '',
    status: '',
    sort: 'oldest',
  })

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
          query.search,
          query.page,
          { role: query.role, status: query.status, sort: query.sort },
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

  function applyQuery(
    page,
    keyword = search,
    role = roleFilter,
    status = statusFilter,
    order = sort,
  ) {
    prepareRequest()
    setQuery({ search: keyword.trim(), page, role, status, sort: order })
  }

  function handleSearchChange(value) {
    setSearch(value)
    prepareRequest()

    const keyword = value.trim()
    const nextQuery = {
      search: keyword,
      page: 1,
      role: roleFilter,
      status: statusFilter,
      sort,
    }

    if (!keyword) {
      setQuery(nextQuery)
      return
    }

    timerRef.current = window.setTimeout(() => setQuery(nextQuery), 150)
  }

  function handleSearch(event) {
    event.preventDefault()
    applyQuery(1)
  }

  function handleClearSearch() {
    setSearch('')
    setRoleFilter('')
    setStatusFilter('')
    setSort('oldest')
    applyQuery(1, '', '', '', 'oldest')
  }

  function refreshUsers() {
    applyQuery(query.page)
  }

  return (
    <div className="account-page admin-users-page">
      <div className="account-page-heading">
        <h1>User Management</h1>

        <p>Manage user accounts, roles and account status.</p>
      </div>

      <section className="account-card">
        <div className="admin-users-toolbar">
          <div>
            <h2>All Users</h2>

            <p role="status">
              {loading
                ? 'Updating results...'
                : pagination
                  ? `${pagination.total} user(s) found`
                  : 'Manage registered accounts'}
            </p>
          </div>

          <div className="admin-toolbar-actions">
          <button type="button" className="account-button" onClick={() => setAddingUser(true)}>Add User</button>
          <button
            type="button"
            className="account-button secondary"
            onClick={refreshUsers}
            disabled={loading}
          >
            Refresh
          </button>
          </div>
        </div>

        <form className="user-search-form" onSubmit={handleSearch}>
          <input
            type="search"
            aria-label="Search users"
            placeholder="Search name, email or university ID..."
            value={search}
            onChange={(event) => handleSearchChange(event.target.value)}
            maxLength={150}
          />

          <button type="submit" className="account-button">
            Search
          </button>

          <button
            type="button"
            className="account-button secondary"
            onClick={handleClearSearch}
          >
            Clear
          </button>
        </form>

        <div className="user-filters">
          <div className="user-filter">
            <label htmlFor="user-role-filter">Role</label>
            <select
              id="user-role-filter"
              value={roleFilter}
              onChange={(event) => {
                const value = event.target.value
                setRoleFilter(value)
                applyQuery(1, search, value, statusFilter)
              }}
            >
              <option value="">All roles</option>
              <option value="admin">Admin</option>
              <option value="member">Member</option>
              <option value="organizer">Organizer</option>
            </select>
          </div>
          <div className="user-filter">
            <label htmlFor="user-status-filter">Status</label>
            <select
              id="user-status-filter"
              value={statusFilter}
              onChange={(event) => {
                const value = event.target.value
                setStatusFilter(value)
                applyQuery(1, search, roleFilter, value)
              }}
            >
              <option value="">All statuses</option>
              <option value="active">Active</option>
              <option value="inactive">Inactive</option>
              <option value="suspended">Suspended</option>
              <option value="archived">Archived</option>
            </select>
          </div>
          <div className="user-filter">
            <label htmlFor="user-sort">Sort by</label>
            <select
              id="user-sort"
              value={sort}
              onChange={(event) => {
                const value = event.target.value
                setSort(value)
                applyQuery(1, search, roleFilter, statusFilter, value)
              }}
            >
              <option value="oldest">Oldest first</option>
              <option value="newest">Newest first</option>
              <option value="name_asc">Name (A–Z)</option>
              <option value="name_desc">Name (Z–A)</option>
              <option value="university_id_asc">University ID (ascending)</option>
              <option value="university_id_desc">University ID (descending)</option>
            </select>
          </div>
        </div>

        {error && (
          <div className="auth-error" role="alert">
            {error}
          </div>
        )}

        {loading && !pagination ? (
          <Skeleton label="Loading users..." rows={5} />
        ) : error ? null : users.length === 0 ? (
          <div className="users-empty">
            <h3>{loading ? 'Updating results...' : 'No users found'}</h3>

            <p>
              {loading ? 'Searching users.' : 'Try another keyword or clear the filters.'}
            </p>
          </div>
        ) : (
          <div className="users-table-wrapper" aria-busy={loading}>
            <table className="users-table">
              <thead>
                <tr>
                  <th>User</th>
                  <th>University ID</th>
                  <th>Role</th>
                  <th>Status</th>
                  <th>Actions</th>
                </tr>
              </thead>

              <tbody>
                {users.map((user) => (
                  <tr key={user.id}>
                    <td>
                      <div className="table-user">
                        <div className="table-avatar">
                          {user.profile_photo_url ? (
                            <img src={user.profile_photo_url} alt="" />
                          ) : (
                            user.full_name?.charAt(0).toUpperCase() || 'U'
                          )}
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

                    <td>
                      <button
                        type="button"
                        className="table-action"
                        disabled={loading}
                        onClick={() => setSelectedUserId(user.id)}
                      >
                        View Details
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

        {pagination && !error && (
          <div className="users-pagination">
            <span>
              Showing {pagination.from ?? 0}–{pagination.to ?? 0} of{' '}
              {pagination.total} users
            </span>

            <div className="pagination-buttons">
              <button
                type="button"
                className="account-button secondary"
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
                className="account-button secondary"
                disabled={loading || pagination.current_page >= pagination.last_page}
                onClick={() => applyQuery(pagination.current_page + 1)}
              >
                Next
              </button>
            </div>
          </div>
        )}
      </section>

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
