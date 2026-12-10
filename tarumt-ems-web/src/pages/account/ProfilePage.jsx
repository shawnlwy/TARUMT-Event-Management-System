import { useEffect, useRef, useState } from 'react'
import ProfileDialog from '../../components/account/ProfileDialog'
import ProfilePhotoDialog from '../../components/account/ProfilePhotoDialog'
import { useNavigate } from 'react-router-dom'
import { useAuth } from '../../context/useAuth'
import { useUi } from '../../context/useUi'

import { profileApi } from '../../api/profileApi'
import { getApiError } from '../../utils/apiError'

function ProfilePage() {
  const { user, setUser } = useAuth()
  const { confirm, notify } = useUi()
  const navigate = useNavigate()
  const photoInput = useRef(null)

  const [form, setForm] = useState({
    full_name: user.full_name || '',
    phone: user.phone || '',
  })

  const [editing, setEditing] = useState(false)
  const [review, setReview] = useState(null)
  const [photoSource, setPhotoSource] = useState(null)
  const [busy, setBusy] = useState('')
  const [error, setError] = useState('')

  function handleChange(event) {
    const { name, value } = event.target

    setForm((previous) => ({
      ...previous,
      [name]: value,
    }))
  }

  function handleError(error) {
    const status = error.response?.status

    if (status === 401) {
      navigate('/login', { replace: true })
      return
    }

    setError(getApiError(error))
  }

  function startEdit() {
    setForm({ full_name: user.full_name || '', phone: user.phone || '' })
    setError('')
    setEditing(true)
  }

  function cancelEdit() {
    setEditing(false)
    setReview(null)
    setError('')
  }

  const payload = {
    full_name: form.full_name.trim(),
    phone: form.phone.trim() || null,
  }

  const changes = [
    { label: 'Full Name', before: user.full_name, after: payload.full_name },
    { label: 'Phone Number', before: user.phone || null, after: payload.phone },
  ].filter(({ before, after }) => before !== after)

  const dirty = editing && changes.length > 0

  useEffect(() => {
    if (!dirty) return
    function warn(event) {
      event.preventDefault()
      event.returnValue = ''
    }
    window.addEventListener('beforeunload', warn)
    return () => window.removeEventListener('beforeunload', warn)
  }, [dirty])

  function handleReview(event) {
    event.preventDefault()
    if (!editing || busy || !dirty) return
    setError('')
    if (!payload.full_name) {
      setError('Please enter your full name.')
      return
    }
    setReview({ payload, changes })
  }

  async function handleSave() {
    if (!review || busy) return
    const data = review.payload
    setReview(null)
    setBusy('save')
    setError('')
    try {
      const response = await profileApi.updateProfile(data)
      setUser(response.data.user)
      setEditing(false)
      notify('Profile updated successfully.')
    } catch (error) {
      handleError(error)
    } finally {
      setBusy('')
    }
  }

  function handlePhotoSelection(event) {
    const file = event.target.files?.[0]
    event.target.value = ''
    if (!editing || !file || busy) return
    setError('')
    if (!['image/jpeg', 'image/png', 'image/webp'].includes(file.type)) {
      setError('Please select a JPG, PNG or WEBP image.')
      return
    }
    if (file.size > 2 * 1024 * 1024) {
      setError('Profile photo must not exceed 2 MB.')
      return
    }
    setPhotoSource(file)
  }

  async function handlePhotoUpload(file) {
    try {
      const response = await profileApi.uploadPhoto(file)
      setUser(response.data.user)
      setPhotoSource(null)
      notify('Profile photo updated successfully.')
    } catch (error) {
      if ([401, 403].includes(error.response?.status)) handleError(error)
      throw error
    }
  }

  async function handleRemovePhoto() {
    if (!editing || busy) return

    if (
      !(await confirm({
        title: 'Remove profile photo?',
        message: 'Your account will use the default avatar instead.',
        confirmLabel: 'Remove Photo',
        danger: true,
      }))
    ) {
      return
    }

    setBusy('remove')
    setError('')

    try {
      const response = await profileApi.removePhoto()
      setUser(response.data.user)

      notify('Profile photo removed successfully.')
    } catch (error) {
      handleError(error)
    } finally {
      setBusy('')
    }
  }

  const details = [
    {
      label: 'Full Name',
      value: user.full_name,
      name: 'full_name',
      type: 'text',
      maxLength: 150,
      required: true,
    },
    { label: 'University ID', value: user.university_id },
    { label: 'Email Address', value: user.email },
    {
      label: 'Phone Number',
      value: user.phone,
      name: 'phone',
      type: 'tel',
      maxLength: 20,
    },
    { label: 'Faculty', value: user.faculty },
    { label: 'Account Role', value: user.role?.name, capitalize: true },
  ]

  return (
    <div className="account-page">
      <div className="account-page-heading">
        <h1>My Profile</h1>
        <p>Manage your personal information and account settings.</p>
      </div>

      {error && (
        <div className="auth-error" role="alert">
          {error}
        </div>
      )}

      <section className="account-card">
        <div className="profile-overview">
          <div className="profile-avatar">
            {user.profile_photo_url ? (
              <img src={user.profile_photo_url} alt="Profile photo" />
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

        {editing && (
          <>
            <input
              ref={photoInput}
              type="file"
              accept="image/jpeg,image/png,image/webp"
              onChange={handlePhotoSelection}
              hidden
            />

            <div className="profile-photo-actions">
              <button
                type="button"
                className="account-button secondary"
                onClick={() => photoInput.current?.click()}
                disabled={Boolean(busy)}
              >
                {user.profile_photo_url ? 'Change Photo' : 'Upload Photo'}
              </button>

              <button
                type="button"
                className="account-button secondary"
                disabled={Boolean(busy)}
                onClick={() => setPhotoSource('camera')}
              >
                Take Photo
              </button>

              {user.profile_photo_url && (
                <button
                  type="button"
                  className="account-button danger"
                  onClick={handleRemovePhoto}
                  disabled={Boolean(busy)}
                >
                  {busy === 'remove' ? 'Removing...' : 'Remove Photo'}
                </button>
              )}
            </div>

            <p className="account-hint">
              JPG, PNG or WEBP. Maximum file size: 2 MB. Photo changes are saved
              separately.
            </p>
          </>
        )}
      </section>

      <section className="account-card">
        <div className="account-card-heading profile-card-heading">
          <div>
            <h2>Personal Information</h2>
            <p>
              {editing
                ? 'Update your personal details.'
                : 'View your personal details.'}
            </p>
          </div>
          {!editing && (
            <button
              type="button"
              className="account-button secondary"
              disabled={Boolean(busy)}
              onClick={startEdit}
            >
              Edit Profile
            </button>
          )}
        </div>

        {editing ? (
          <form className="account-form" onSubmit={handleReview}>
            <div className="account-form-grid">
              {details.map((detail) =>
                detail.name ? (
                  <div className="auth-field" key={detail.label}>
                    <label htmlFor={detail.name}>{detail.label}</label>
                    <input
                      id={detail.name}
                      name={detail.name}
                      type={detail.type}
                      value={form[detail.name]}
                      onChange={handleChange}
                      disabled={Boolean(busy)}
                      maxLength={detail.maxLength}
                      required={detail.required}
                    />
                  </div>
                ) : (
                  <div
                    className="profile-detail profile-detail-fixed"
                    key={detail.label}
                  >
                    <span className="profile-detail-label">{detail.label}</span>
                    <p className={detail.capitalize ? 'capitalize' : undefined}>
                      {detail.value || 'Not provided'}
                    </p>
                  </div>
                ),
              )}
            </div>
            <div className="account-form-actions">
              <button
                type="button"
                className="account-button secondary"
                onClick={cancelEdit}
                disabled={Boolean(busy)}
              >
                Cancel
              </button>
              <button
                type="submit"
                className="account-button"
                disabled={Boolean(busy) || !dirty}
              >
                {busy === 'save' ? 'Saving...' : 'Save Changes'}
              </button>
            </div>
          </form>
        ) : (
          <dl className="profile-details">
            {details.map((detail) => (
              <div className="profile-detail" key={detail.label}>
                <dt className="profile-detail-label">{detail.label}</dt>
                <dd className={detail.capitalize ? 'capitalize' : undefined}>
                  {detail.value || 'Not provided'}
                </dd>
              </div>
            ))}
          </dl>
        )}
      </section>

      {review && (
        <ProfileDialog
          title="Review profile changes"
          onClose={() => setReview(null)}
        >
          <p className="profile-dialog-description">
            Confirm your updated information before saving.
          </p>
          <div className="profile-review-list">
            {review.changes.map(({ label, before, after }) => (
              <div className="profile-review-row" key={label}>
                <h3>{label}</h3>
                <div>
                  <span>Before</span>
                  <p>{before || 'Not provided'}</p>
                </div>
                <div>
                  <span>After</span>
                  <p>{after || 'Not provided'}</p>
                </div>
              </div>
            ))}
          </div>
          <div className="profile-dialog-actions">
            <button
              type="button"
              className="account-button secondary"
              onClick={() => setReview(null)}
            >
              Go Back
            </button>
            <button
              type="button"
              className="account-button"
              onClick={handleSave}
            >
              Confirm Save
            </button>
          </div>
        </ProfileDialog>
      )}

      {editing && photoSource && (
        <ProfilePhotoDialog
          source={photoSource}
          onClose={() => setPhotoSource(null)}
          onUpload={handlePhotoUpload}
        />
      )}

      {user.role?.name !== 'admin' && (
        <section className="account-card">
          <div className="account-card-heading">
            <h2>My Event Participation</h2>
            <p>Your event registration overview.</p>
          </div>

          <div className="event-summary-grid">
            {[
              'Registered Events',
              'Attended Events',
              'Upcoming Events',
              'Cancelled Registrations',
            ].map((label) => (
              <div className="event-summary-item" key={label}>
                <strong>—</strong>
                <span>{label}</span>
              </div>
            ))}
          </div>

          <p className="account-hint">
            Event registration service is currently unavailable.
          </p>
        </section>
      )}
    </div>
  )
}

export default ProfilePage
