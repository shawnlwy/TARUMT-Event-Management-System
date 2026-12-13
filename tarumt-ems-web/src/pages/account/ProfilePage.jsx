/**
 * Author: TAN LI JUN
 * Module: Module 1 - Account Management
 */

import { useEffect, useRef, useState } from 'react'
import PageHeader from '../../components/PageHeader'
import ProfileAvatar from '../../components/account/ProfileAvatar'
import ProfileDialog from '../../components/account/ProfileDialog'
import ProfilePhotoDialog from '../../components/account/ProfilePhotoDialog'
import { useNavigate } from 'react-router-dom'
import { useAuth } from '../../context/useAuth'
import { useUi } from '../../context/useUi'

import { profileApi } from '../../api/profileApi'
import { getApiError } from '../../utils/apiError'
import EventSummary from '../../components/account/EventSummary'
import AttendanceHistory from '../../components/account/AttendanceHistory'

function DraftPhotoPreview({ file }) {
  const imageRef = useRef(null)

  useEffect(() => {
    const url = URL.createObjectURL(file)
    if (imageRef.current) imageRef.current.src = url
    return () => URL.revokeObjectURL(url)
  }, [file])

  return <img ref={imageRef} alt="Unsaved profile photo" />
}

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
  const [photoDraft, setPhotoDraft] = useState(null)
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
    setPhotoDraft(null)
    setError('')
    setEditing(true)
  }

  function cancelEdit() {
    setEditing(false)
    setReview(null)
    setPhotoSource(null)
    setPhotoDraft(null)
    setError('')
  }

  const payload = {
    full_name: form.full_name.trim(),
    phone: form.phone.trim() || null,
  }

  const detailChanges = [
    { label: 'Full Name', before: user.full_name, after: payload.full_name },
    { label: 'Phone Number', before: user.phone || null, after: payload.phone },
  ].filter(({ before, after }) => before !== after)

  const changes = [...detailChanges]
  if (photoDraft) {
    changes.push({
      label: 'Profile Photo',
      before: user.profile_photo_url ? 'Current photo' : 'Default avatar',
      after: photoDraft.type === 'remove' ? 'Default avatar' : 'New photo',
    })
  }

  const hasPhoto = photoDraft
    ? photoDraft.type === 'upload'
    : Boolean(user.profile_photo_url)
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
    setReview({ payload, changes, saveDetails: detailChanges.length > 0, photoDraft })
  }

  async function handleSave() {
    if (!review || busy) return
    const pending = review
    setReview(null)
    setBusy('save')
    setError('')
    let detailsSaved = false
    try {
      if (pending.saveDetails) {
        const response = await profileApi.updateProfile(pending.payload)
        setUser(response.data.user)
        setForm({
          full_name: response.data.user.full_name || '',
          phone: response.data.user.phone || '',
        })
        detailsSaved = true
      }
      if (pending.photoDraft) {
        const response = pending.photoDraft.type === 'remove'
          ? await profileApi.removePhoto()
          : await profileApi.uploadPhoto(pending.photoDraft.file)
        setUser(response.data.user)
        setPhotoDraft(null)
      }
      setEditing(false)
      notify('Profile updated successfully.')
    } catch (error) {
      if (detailsSaved && error.response?.status !== 401) {
        setError(`Personal information was saved, but the photo was not confirmed. ${getApiError(error)} Please try saving the photo again.`)
      } else {
        handleError(error)
      }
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

  function handlePhotoUpload(file) {
    setPhotoDraft({ type: 'upload', file })
    setPhotoSource(null)
    setError('')
  }

  async function handleRemovePhoto() {
    if (!editing || busy) return

    if (
      !(await confirm({
        title: 'Remove profile photo?',
        message: 'The default avatar will be used after you save your changes.',
        confirmLabel: 'Remove Photo',
        danger: true,
      }))
    ) {
      return
    }

    setPhotoDraft(user.profile_photo_url ? { type: 'remove' } : null)
    setError('')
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
    <div className="account-page my-profile-page">
      <PageHeader
        title="My Profile"
        subtitle="Manage your personal information and account settings."
        actions={!editing && (
          <button type="button" className="btn btn-brand btn-sm" disabled={Boolean(busy)} onClick={startEdit}>
            <i className="bi bi-pencil me-1" aria-hidden="true" /> Edit Profile
          </button>
        )}
      />
      {error && (
        <div className="auth-error" role="alert">
          {error}
        </div>
      )}

      <section className="account-card">
        <div>
          <div className="profile-overview">
            <div className="profile-avatar">
              {photoDraft?.type === 'upload' ? (
                <DraftPhotoPreview file={photoDraft.file} />
              ) : photoDraft?.type === 'remove' ? (
                user.full_name?.charAt(0).toUpperCase() || 'U'
              ) : (
                <ProfileAvatar user={user} alt="Profile photo" />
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
                {hasPhoto ? 'Change Photo' : 'Upload Photo'}
              </button>

              <button
                type="button"
                className="account-button secondary"
                disabled={Boolean(busy)}
                onClick={() => setPhotoSource('camera')}
              >
                Take Photo
              </button>

              {hasPhoto && (
                <button
                  type="button"
                  className="account-button danger"
                  onClick={handleRemovePhoto}
                  disabled={Boolean(busy)}
                >
                  Remove Photo
                </button>
              )}
            </div>

            <p className="account-hint">
              JPG, PNG or WEBP. Maximum file size: 2 MB. Photo changes are saved
              when you select Save Changes and Confirm Save.
            </p>
          </>
        )}
      </section>

      <section className="account-card">
        <div className="account-card-heading">
          <h2>Personal Information</h2>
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
        <EventSummary key={`summary-${user.id}`} />
      )}

      {['member', 'organizer'].includes(user.role?.name) && (
        <AttendanceHistory key={`attendance-${user.id}`} />
      )}
    </div>
  )
}


export default ProfilePage
