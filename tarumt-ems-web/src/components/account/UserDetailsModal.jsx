import { useEffect, useRef, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { useUi } from '../../context/useUi'
import Skeleton from '../ui/Skeleton'

import { adminUserApi } from '../../api/adminUserApi'
import { getApiError } from '../../utils/apiError'

function UserDetailsModal({ userId, onClose, onUpdated }) {
  const dialogRef = useRef(null)
  const navigate = useNavigate()
  const { confirm } = useUi()

  const [user, setUser] = useState(null)
  const [role, setRole] = useState('')
  const [status, setStatus] = useState('')

  const [loading, setLoading] = useState(true)
  const [busy, setBusy] = useState('')
  const [error, setError] = useState('')
  const [success, setSuccess] = useState('')

  useEffect(() => {
    const dialog = dialogRef.current

    dialog.showModal()

    return () => dialog.close()
  }, [])

  useEffect(() => {
    let cancelled = false

    async function loadUser() {
      try {
        const response = await adminUserApi.getUser(userId)

        if (!cancelled) {
          const data = response.data.user ?? response.data

          setUser(data)
          setRole(data.role?.name || '')
          setStatus(data.status)
        }
      } catch (error) {
        if (cancelled) return

        if (error.response?.status === 401) {
          navigate('/login', { replace: true })
          return
        }

        setError(getApiError(error))
      } finally {
        if (!cancelled) {
          setLoading(false)
        }
      }
    }

    loadUser()

    return () => {
      cancelled = true
    }
  }, [userId, navigate])

  function handleError(error) {
    if (error.response?.status === 401) {
      navigate('/login', { replace: true })
      return
    }

    setError(getApiError(error))
  }

  async function handleRoleUpdate() {
    if (!user || busy || user.role?.name === 'admin') return

    if (
      !(await confirm({
        title: 'Change user role?',
        message: `Change this user's role to ${role}? Existing login tokens will be revoked.`,
        confirmLabel: 'Update Role',
      }))
    ) {
      return
    }

    setBusy('role')
    setError('')
    setSuccess('')

    try {
      const response = await adminUserApi.updateRole(user.id, role)

      const updated = response.data.user

      setUser(updated)
      setRole(updated.role?.name || '')

      setSuccess('User role updated successfully.')
      onUpdated()
    } catch (error) {
      handleError(error)
    } finally {
      setBusy('')
    }
  }

  async function handleStatusUpdate() {
    if (!user || busy || user.role?.name === 'admin') return

    if (
      !(await confirm({
        title: 'Change account status?',
        message: `Change this account to ${status}? Existing login tokens will be revoked.`,
        confirmLabel: 'Update Status',
        danger: status !== 'active',
      }))
    ) {
      return
    }

    setBusy('status')
    setError('')
    setSuccess('')

    try {
      const response = await adminUserApi.updateStatus(user.id, status)

      const updated = response.data.user

      setUser(updated)
      setStatus(updated.status)

      setSuccess('Account status updated successfully.')
      onUpdated()
    } catch (error) {
      handleError(error)
    } finally {
      setBusy('')
    }
  }

  function formatDate(value) {
    return value ? new Date(value).toLocaleString('en-MY') : 'Never'
  }

  const isAdmin = user?.role?.name === 'admin'

  return (
    <dialog
      ref={dialogRef}
      className="user-modal"
      aria-labelledby="user-modal-title"
      onCancel={(event) => {
        event.preventDefault()

        if (!busy) onClose()
      }}
    >
      <div className="user-modal-header">
        <h2 id="user-modal-title">User Details</h2>

        <button
          type="button"
          className="modal-close"
          onClick={onClose}
          disabled={Boolean(busy)}
          aria-label="Close user details"
        >
          ×
        </button>
      </div>

      <div className="user-modal-content">
        {loading && <Skeleton label="Loading user details..." />}

        {error && (
          <div className="auth-error" role="alert">
            {error}
          </div>
        )}

        {success && (
          <div className="auth-success" role="status">
            {success}
          </div>
        )}

        {user && (
          <>
            <div className="profile-overview">
              <div className="profile-avatar">
                {user.profile_photo_url ? (
                  <img src={user.profile_photo_url} alt="Profile" />
                ) : (
                  user.full_name?.charAt(0).toUpperCase() || 'U'
                )}
              </div>

              <div className="profile-identity">
                <h2>{user.full_name}</h2>
                <p>{user.university_id}</p>

                <div className="profile-badges">
                  <span className="role-badge">{user.role?.name}</span>

                  <span className={`status-badge ${user.status}`}>
                    {user.status}
                  </span>
                </div>
              </div>
            </div>

            <div className="user-detail-grid">
              {[
                ['User ID', user.id],
                ['University ID', user.university_id],
                ['Email Address', user.email],
                ['Phone Number', user.phone],
                ['Faculty', user.faculty],
                ['Last Login', formatDate(user.last_login_at)],
                ['Date Registered', formatDate(user.created_at)],
              ].map(([label, value]) => (
                <div className="user-detail-item" key={label}>
                  <span>{label}</span>
                  <strong>{value ?? 'Not provided'}</strong>
                </div>
              ))}
            </div>

            {isAdmin ? (
              <div className="security-notice">
                Administrator accounts are protected and cannot be modified
                here.
              </div>
            ) : (
              <>
                <section className="user-management-section">
                  <h3>Account Role</h3>

                  <div className="auth-field">
                    <label htmlFor="edit-role">Assign Role</label>

                    <select
                      id="edit-role"
                      value={role}
                      onChange={(event) => setRole(event.target.value)}
                      disabled={Boolean(busy)}
                    >
                      <option value="member">Member</option>
                      <option value="organizer">Organizer</option>
                    </select>
                  </div>

                  <button
                    type="button"
                    className="account-button"
                    onClick={handleRoleUpdate}
                    disabled={Boolean(busy) || role === user.role?.name}
                  >
                    {busy === 'role' ? 'Updating...' : 'Update Role'}
                  </button>
                </section>

                <section className="user-management-section">
                  <h3>Account Status</h3>

                  <div className="auth-field">
                    <label htmlFor="edit-status">Change Status</label>

                    <select
                      id="edit-status"
                      value={status}
                      onChange={(event) => setStatus(event.target.value)}
                      disabled={Boolean(busy)}
                    >
                      <option value="active">Active</option>
                      <option value="inactive">Inactive</option>
                      <option value="suspended">Suspended</option>
                    </select>
                  </div>

                  <p className="account-hint">
                    Changing the account role or status will revoke the user's
                    existing login tokens.
                  </p>

                  <button
                    type="button"
                    className={`account-button ${
                      status === 'suspended' ? 'danger' : ''
                    }`}
                    onClick={handleStatusUpdate}
                    disabled={Boolean(busy) || status === user.status}
                  >
                    {busy === 'status' ? 'Updating...' : 'Update Status'}
                  </button>
                </section>
              </>
            )}
          </>
        )}
      </div>

      <div className="user-modal-footer">
        <button
          type="button"
          className="account-button secondary"
          onClick={onClose}
          disabled={Boolean(busy)}
        >
          Close
        </button>
      </div>
    </dialog>
  )
}

export default UserDetailsModal
