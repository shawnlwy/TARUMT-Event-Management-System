/**
 * Author: TAN LI JUN
 * Module: Module 1 - Account Management
 */

import { useEffect, useRef, useState } from 'react'
import ProfileAvatar from './ProfileAvatar'
import { useNavigate } from 'react-router-dom'
import { useUi } from '../../context/useUi'
import Skeleton from '../ui/Skeleton'

import { adminUserApi } from '../../api/adminUserApi'
import { getApiError } from '../../utils/apiError'

import { facultyCodes, canSuggestUniversityId, formatUniversityId } from '../../utils/accountUniversityId'

const faculties = Object.keys(facultyCodes)
const emptyProfile = { full_name: '', university_id: '', email: '', phone: '', faculty: '' }

function profileFields(user) {
  return Object.fromEntries(Object.keys(emptyProfile).map(key => [key, user[key] ?? '']))
}

function UserDetailsModal({ userId, onClose, onUpdated }) {
  const dialogRef = useRef(null)
  const navigate = useNavigate()
  const { confirm } = useUi()

  const [user, setUser] = useState(null)
  const [role, setRole] = useState('')
  const [status, setStatus] = useState('')

  const creating = userId === null
  const [profile, setProfile] = useState(emptyProfile)
  const [editingId, setEditingId] = useState(false)
  const [useOriginalId, setUseOriginalId] = useState(false)
  const [editing, setEditing] = useState(creating)
  const [loading, setLoading] = useState(!creating)
  const [busy, setBusy] = useState('')
  const [error, setError] = useState('')
  const [success, setSuccess] = useState('')

  const canSuggestId = creating && canSuggestUniversityId(profile.university_id, profile.faculty)
  const formattedId = formatUniversityId(profile.university_id, profile.faculty, useOriginalId)

  useEffect(() => {
    const dialog = dialogRef.current

    dialog.showModal()

    return () => dialog.close()
  }, [])

  useEffect(() => {
    if (creating) return
    let cancelled = false

    async function loadUser() {
      try {
        const response = await adminUserApi.getUser(userId)

        if (!cancelled) {
          const data = response.data.user ?? response.data

          setUser(data)
          setProfile(profileFields(data))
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
  }, [userId, navigate, creating])

  function handleError(error) {
    if (error.response?.status === 401) {
      navigate('/login', { replace: true })
      return
    }

    setError(error.response?.status === 409 ? error.response.data.message : getApiError(error))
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

  async function saveProfile(event) {
    event.preventDefault()
    if (busy || (!creating && (!user || user.archived_at || user.role?.name === 'admin'))) return
    setBusy('profile')
    setError('')
    setSuccess('')
    try {
      const data = { full_name: profile.full_name, phone: profile.phone || null }
      const response = creating
        ? await adminUserApi.createUser({ ...data, faculty: profile.faculty || null, email: profile.email, university_id: formattedId.trim().toUpperCase() })
        : await adminUserApi.updateUser(user.id, data)
      setUser(response.data.user)
      setProfile(profileFields(response.data.user))
      setEditing(false)
      setSuccess(response.data.message)
      onUpdated()
    } catch (error) {
      handleError(error)
    } finally {
      setBusy('')
    }
  }

  async function handleArchive(restore = false) {
    if (!user || busy || user.role?.name === 'admin') return
    if (!(await confirm({
      title: restore ? 'Restore account?' : 'Archive account?',
      message: restore ? 'The account will remain inactive until you explicitly reactivate it.' : 'Sign-in access will be revoked. Registration, attendance and other historical records will be retained.',
      confirmLabel: restore ? 'Restore Account' : 'Archive Account',
      danger: !restore,
    }))) return
    setBusy('archive')
    setError('')
    setSuccess('')
    try {
      const response = await (restore ? adminUserApi.restoreUser(user.id) : adminUserApi.archiveUser(user.id))
      setUser(response.data.user)
      setStatus(response.data.user.status)
      setSuccess(response.data.message)
      onUpdated()
    } catch (error) {
      handleError(error)
    } finally {
      setBusy('')
    }
  }

  function formatDate(value) {
    return value ? new Date(value).toLocaleString('en-MY', { timeZone: 'Asia/Kuala_Lumpur' }) : 'Never'
  }

  const isAdmin = user?.role?.name === 'admin'

  return (
    <dialog
      ref={dialogRef}
      className="user-modal user-drawer"
      aria-labelledby="user-modal-title"
      onCancel={(event) => {
        event.preventDefault()

        if (!busy) onClose()
      }}
    >
      <div className="user-modal-header">
        <h2 id="user-modal-title">{creating ? (user ? 'Member Created' : 'Add User') : 'User Details'}</h2>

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

        {editing && (
          <form className="user-profile-form" onSubmit={saveProfile}>
            {creating && <p className="account-hint">New accounts are created as Members. An email invitation directs the user to Forgot Password to set their own password.</p>}
            {!creating && (
              <>
                <div className="auth-field">
                  <label htmlFor="admin-readonly-university-id">University ID</label>
                  <input id="admin-readonly-university-id" value={profile.university_id} disabled style={{ opacity: 0.7, cursor: 'not-allowed' }} />
                </div>
                <div className="auth-field">
                  <label htmlFor="admin-readonly-email">Email Address</label>
                  <input id="admin-readonly-email" value={profile.email} disabled style={{ opacity: 0.7, cursor: 'not-allowed' }} />
                </div>
              </>
            )}
            {[
              ['full_name', 'Full Name', 'text', 150],
              ...(creating ? [['university_id', 'University ID', 'text', 11], ['email', 'Email Address', 'email', 150]] : []),
              ['phone', 'Phone Number', 'tel', 20],
            ].map(([key, label, type, max]) => (
              <div className="auth-field" key={key}>
                <label htmlFor={`admin-profile-${key}`}>{label}</label>
                <input
                  id={`admin-profile-${key}`}
                  type={type}
                  maxLength={max}
                  required={key !== 'phone'}
                  disabled={Boolean(busy)}
                  value={key === 'university_id' && !editingId ? formattedId : profile[key]}
                  placeholder={key === 'university_id' ? 'e.g. 26WMR123456' : undefined}
                  pattern={key === 'university_id' ? '[A-Za-z0-9]+' : undefined}
                  onFocus={key === 'university_id' ? () => setEditingId(true) : undefined}
                  onBlur={key === 'university_id' ? () => setEditingId(false) : undefined}
                  onChange={event => setProfile(old => ({ ...old, [key]: key === 'university_id' ? event.target.value.toUpperCase() : event.target.value }))}
                />
                {key === 'university_id' && <small className="account-hint">Enter your original digits or the full University ID.</small>}
              </div>
            ))}
            <div className="auth-field">
              <label htmlFor="admin-profile-faculty">Faculty</label>
              {creating ? (
                <select id="admin-profile-faculty" value={profile.faculty} disabled={Boolean(busy)} onChange={event => setProfile(old => ({ ...old, faculty: event.target.value }))}>
                  <option value="">Not provided</option>
                  {faculties.map(value => <option key={value} value={value}>{value}</option>)}
                </select>
              ) : (
                <>
                  <input id="admin-profile-faculty" value={profile.faculty || 'Not provided'} disabled style={{ opacity: 0.7, cursor: 'not-allowed' }} />
                  <small className="account-hint">University ID, email address and faculty are read-only after account creation.</small>
                </>
              )}
            </div>
            {canSuggestId && (
              <div className="border rounded-3 p-3" style={{ borderColor: 'var(--line)', background: 'var(--surface-raised)', color: 'var(--paper)' }}>
                <p className="account-hint mb-2">The faculty code is inserted after the first two digits. Confirm the ID matches the university record.</p>
                <div className="form-check mb-2">
                  <input className="form-check-input" type="checkbox" id="admin-use-original-id" checked={useOriginalId} disabled={Boolean(busy)} onChange={event => setUseOriginalId(event.target.checked)} />
                  <label className="form-check-label" htmlFor="admin-use-original-id">Use original ID ({profile.university_id})</label>
                </div>
                <p className="mb-0" role="status">University ID: <strong>{formattedId}</strong></p>
              </div>
            )}
            <div className="admin-toolbar-actions">
              <button type="submit" className="account-button" disabled={Boolean(busy)}>{busy ? 'Saving...' : creating ? 'Create Member' : 'Save Changes'}</button>
              {!creating && <button type="button" className="account-button secondary" disabled={Boolean(busy)} onClick={() => { setEditing(false); setProfile(profileFields(user)); setError('') }}>Cancel</button>}
            </div>
          </form>
        )}
        {user && !editing && (
          <>
            <div className="profile-overview">
              <div className="profile-avatar">
                <ProfileAvatar user={user} admin alt="Profile" />
              </div>

              <div className="profile-identity">
                <h2>{user.full_name}</h2>
                <p>{user.university_id}</p>

                <div className="profile-badges">
                  <span className="role-badge">{user.role?.name}</span>

                  <span className={`status-badge ${user.archived_at ? 'archived' : user.status}`}>
                    {user.archived_at ? 'archived' : user.status}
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
            ) : creating ? null : user.archived_at ? (
              <section className="user-management-section">
                <h3>Archived Account</h3>
                <p className="account-hint">Archived on {formatDate(user.archived_at)}. Historical records remain available.</p>
                <button type="button" className="account-button" disabled={Boolean(busy)} onClick={() => handleArchive(true)}>Restore Account</button>
              </section>
            ) : (
              <>
                <button type="button" className="account-button secondary" disabled={Boolean(busy)} onClick={() => { setEditing(true); setSuccess(''); setError('') }}>Edit User</button>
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
                <section className="user-management-section">
                  <h3>Archive Account</h3>
                  <p className="account-hint">Disable sign-in while preserving the user's historical event records.</p>
                  <button type="button" className="account-button danger" disabled={Boolean(busy)} onClick={() => handleArchive()}>{busy === 'archive' ? 'Updating...' : 'Archive Account'}</button>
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
