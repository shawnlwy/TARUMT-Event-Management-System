import { useEffect, useRef, useState } from 'react'
import api, { getErrorMessage, toInputDateTime } from '../api/client'
import { readImageFilesAsBase64 } from '../api/imageUtils'
import DateTime30Input from './DateTime30Input'

const emptySession = () => ({
  session_title: '',
  start_datetime: '',
  end_datetime: '',
  notes: '',
})

// Setup start and teardown end are set once for the whole event and saved on every session row.
function sharedWindow(schedules = []) {
  const setup = schedules.map((s) => s.setup_start_datetime).find(Boolean)
  const teardown = schedules.map((s) => s.teardown_end_datetime).find(Boolean)
  return { setup: toInputDateTime(setup), teardown: toInputDateTime(teardown) }
}

function hasMeaningfulInput(form, schedules, bannerImages) {
  if (
    form.setup_start_datetime ||
    form.teardown_end_datetime ||
    form.title.trim() ||
    form.description.trim() ||
    form.category_id ||
    form.banner_url.trim() ||
    form.edition_label.trim() ||
    form.new_series_name.trim() ||
    form.series_id
  ) {
    return true
  }
  if (bannerImages.length > 0) return true
  return schedules.some(
    (s) =>
      s.session_title.trim() ||
      s.start_datetime ||
      s.end_datetime ||
      s.notes.trim()
  )
}

function buildPayload(form, schedules, bannerImages, isNew, submitNow) {
  const payload = {
    category_id: form.category_id ? Number(form.category_id) : null,
    title: form.title.trim() || null,
    description: form.description.trim() || null,
    banner_url: form.banner_url.trim() || null,
    requires_registration: form.requires_registration,
    requires_venue: form.requires_venue,
    max_capacity: form.requires_registration && form.max_capacity ? Number(form.max_capacity) : null,
    registration_deadline: form.requires_registration && form.registration_deadline ? form.registration_deadline : null,
    edition_label: form.edition_label.trim() || null,
    submit_now: submitNow,
    banner_images: bannerImages,
    setup_start_datetime: form.setup_start_datetime || null,
    teardown_end_datetime: form.teardown_end_datetime || null,
    schedules: schedules
      .filter(
        (s) =>
          s.session_title.trim() ||
          s.start_datetime ||
          s.end_datetime ||
          s.notes.trim()
      )
      .map((s) => ({
        session_title: s.session_title.trim() || null,
        start_datetime: s.start_datetime || null,
        end_datetime: s.end_datetime || null,
        notes: s.notes.trim() || null,
      })),
  }

  if (isNew) {
    if (form.new_series_name.trim()) {
      payload.new_series_name = form.new_series_name.trim()
      payload.new_series_description = form.new_series_description || null
    } else if (form.series_id) {
      payload.series_id = Number(form.series_id)
    }
  }

  return payload
}

export default function EventFormModal({ event, categories, seriesList, onClose, onSaved, notify }) {
  const [draftEventId, setDraftEventId] = useState(event?.id || null)
  const isEdit = Boolean(draftEventId)
  const canAutoSave = !event || event.status === 'draft'

  const [form, setForm] = useState(() =>
    event
      ? {
          category_id: event.category_id ? String(event.category_id) : '',
          series_id: event.series_id ? String(event.series_id) : '',
          new_series_name: '',
          new_series_description: '',
          edition_label: event.edition_label || '',
          title: event.title || '',
          description: event.description || '',
          banner_url: event.banner_url || '',
          requires_registration: Boolean(event.requires_registration),
          requires_venue: event.requires_venue !== undefined ? Boolean(event.requires_venue) : true,
          max_capacity: event.max_capacity ?? '',
          registration_deadline: toInputDateTime(event.registration_deadline),
          setup_start_datetime: sharedWindow(event.schedules).setup,
          teardown_end_datetime: sharedWindow(event.schedules).teardown,
        }
      : {
          category_id: '',
          series_id: '',
          new_series_name: '',
          new_series_description: '',
          edition_label: '',
          title: '',
          description: '',
          banner_url: '',
          requires_registration: true,
          requires_venue: true,
          max_capacity: '',
          registration_deadline: '',
          setup_start_datetime: '',
          teardown_end_datetime: '',
        }
  )
  const [schedules, setSchedules] = useState(() =>
    event?.schedules?.length
      ? event.schedules.map((s) => ({
          session_title: s.session_title || '',
          start_datetime: toInputDateTime(s.start_datetime),
          end_datetime: toInputDateTime(s.end_datetime),
          notes: s.notes || '',
        }))
      : [emptySession()]
  )
  const [bannerImages, setBannerImages] = useState(() =>
    (event?.banner_images || []).map((img) => ({ data: img.image_data, caption: img.caption || '' }))
  )
  const [error, setError] = useState('')
  const [saving, setSaving] = useState(false)
  const [autoSaveNote, setAutoSaveNote] = useState('')

  const dirtyRef = useRef(false)
  const autoSavedRef = useRef(false)
  const draftIdRef = useRef(draftEventId)
  useEffect(() => {
    draftIdRef.current = draftEventId
  }, [draftEventId])

  const markDirty = () => {
    dirtyRef.current = true
  }

  const updateForm = (patch) => {
    markDirty()
    setForm((prev) => ({ ...prev, ...patch }))
  }

  const updateSession = (idx, field, value) => {
    markDirty()
    setSchedules((prev) => prev.map((s, i) => (i === idx ? { ...s, [field]: value } : s)))
  }

  const handleBannerPick = async (e) => {
    setError('')
    try {
      const items = await readImageFilesAsBase64(e.target.files)
      markDirty()
      setBannerImages((prev) => [...prev, ...items].slice(0, 10))
    } catch (err) {
      setError(err.message)
    } finally {
      e.target.value = ''
    }
  }

  useEffect(() => {
    if (!canAutoSave || !dirtyRef.current || saving) return
    if (!hasMeaningfulInput(form, schedules, bannerImages)) return

    const timer = setTimeout(() => {
      const currentId = draftIdRef.current
      const payload = buildPayload(form, schedules, bannerImages, !currentId, false)
      setAutoSaveNote('Auto-saving draft...')

      const req = currentId ? api.put(`/events/${currentId}`, payload) : api.post('/events', payload)
      req
        .then(({ data }) => {
          if (!currentId && data?.event?.id) {
            setDraftEventId(data.event.id)
          }
          autoSavedRef.current = true
          dirtyRef.current = false
          setAutoSaveNote(`Draft auto-saved at ${new Date().toLocaleTimeString()}`)
        })
        .catch((err) => {
          setAutoSaveNote(`Auto-save paused: ${getErrorMessage(err, 'check inputs')}`)
        })
    }, 1200)

    return () => clearTimeout(timer)
  }, [form, schedules, bannerImages, canAutoSave, saving])

  const handleClose = () => {
    if (autoSavedRef.current) {
      onSaved()
    } else {
      onClose()
    }
  }

  const handleSubmit = async (submitNow) => {
    setError('')
    setSaving(true)
    try {
      const currentId = draftIdRef.current
      const payload = buildPayload(form, schedules, bannerImages, !currentId, submitNow)

      if (!currentId) {
        await api.post('/events', payload)
        notify(submitNow ? 'Event created and submitted for approval.' : 'Event draft saved.')
      } else {
        await api.put(`/events/${currentId}`, payload)
        if (submitNow) {
          await api.patch(`/events/${currentId}/submit`)
          notify('Event updated and submitted for approval.')
        } else {
          notify('Draft saved.')
        }
      }
      onSaved()
    } catch (err) {
      setError(getErrorMessage(err, 'Failed to save event.'))
    } finally {
      setSaving(false)
    }
  }

  return (
    <div className="modal-backdrop" onClick={handleClose}>
      <div className="modal modal-lg" onClick={(e) => e.stopPropagation()}>
        <div className="modal-header">
          <div>
            <h3>{event ? `Edit Event: ${event.title || '(Untitled Draft)'}` : 'Propose New Event'}</h3>
            {autoSaveNote && <div className="muted">{autoSaveNote}</div>}
          </div>
          <button className="btn btn-ghost btn-sm" onClick={handleClose}>
            ✕
          </button>
        </div>

        <div className="modal-body">
          {error && <div className="alert alert-error">{error}</div>}

          <div className="form-row">
            <div className="form-group">
              <label>Title (Required to submit)</label>
              <input value={form.title} onChange={(e) => updateForm({ title: e.target.value })} placeholder="e.g. AI Innovation Day" />
            </div>
            <div className="form-group">
              <label>Category (Required to submit)</label>
              <select value={form.category_id} onChange={(e) => updateForm({ category_id: e.target.value })}>
                <option value="">Select category (optional for draft)</option>
                {categories.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="form-group">
            <label>Description (Min 20 chars to submit)</label>
            <textarea rows={3} value={form.description} onChange={(e) => updateForm({ description: e.target.value })} />
          </div>

          <div className="form-row">
            <div className="form-group">
              <label>Event Format / Venue</label>
              <select
                value={form.requires_venue ? '1' : '0'}
                onChange={(e) => updateForm({ requires_venue: e.target.value === '1' })}
              >
                <option value="1">Physical Event (Requires Approved Venue)</option>
                <option value="0">Online Event (No Venue Needed)</option>
              </select>
            </div>
            <div className="form-group">
              <label>Registration Type</label>
              <select
                value={form.requires_registration ? '1' : '0'}
                onChange={(e) => updateForm({ requires_registration: e.target.value === '1' })}
              >
                <option value="1">Requires Registration</option>
                <option value="0">Walk-in (No Registration)</option>
              </select>
            </div>
            {form.requires_registration && (
              <>
                <div className="form-group">
                  <label>Max Capacity</label>
                  <input
                    type="number"
                    min="1"
                    value={form.max_capacity}
                    onChange={(e) => updateForm({ max_capacity: e.target.value })}
                  />
                </div>
                <div className="form-group">
                  <label>Registration Deadline (30-min slots; must be before first session starts)</label>
                  <DateTime30Input
                    value={form.registration_deadline}
                    onChange={(val) => updateForm({ registration_deadline: val })}
                  />
                </div>
              </>
            )}
          </div>

          {!isEdit && (
            <div className="session-box">
              <strong style={{ fontSize: '0.88rem' }}>Event Series (Optional)</strong>
              <div className="form-row">
                <div className="form-group">
                  <label>Existing Series</label>
                  <select
                    value={form.series_id}
                    disabled={Boolean(form.new_series_name.trim())}
                    onChange={(e) => updateForm({ series_id: e.target.value })}
                  >
                    <option value="">Standalone Event</option>
                    {seriesList.map((s) => (
                      <option key={s.id} value={s.id}>
                        {s.name} ({s.status})
                      </option>
                    ))}
                  </select>
                </div>
                <div className="form-group">
                  <label>Or New Series Name</label>
                  <input
                    placeholder="e.g. TechWeek 2026"
                    value={form.new_series_name}
                    onChange={(e) => updateForm({ new_series_name: e.target.value })}
                  />
                </div>
                <div className="form-group">
                  <label>Edition Label</label>
                  <input
                    placeholder="e.g. Vol. 1 / 2026"
                    value={form.edition_label}
                    onChange={(e) => updateForm({ edition_label: e.target.value })}
                  />
                </div>
              </div>
            </div>
          )}

          <div className="session-box">
            <div className="form-group">
              <label>Banner Images (Optional for proposal, at least 1 required to publish • JPEG/PNG/WebP ≤ 2 MB)</label>
              <input type="file" accept="image/jpeg,image/png,image/webp" multiple onChange={handleBannerPick} />
            </div>
            {bannerImages.length > 0 && (
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(130px, 1fr))', gap: '0.5rem' }}>
                {bannerImages.map((img, idx) => (
                  <div key={idx} className="card" style={{ padding: '0.4rem', display: 'flex', flexDirection: 'column', gap: '0.35rem' }}>
                    <img src={img.data} alt="Banner" style={{ width: '100%', height: 80, objectFit: 'cover', borderRadius: 6 }} />
                    <button
                      type="button"
                      className="btn btn-ghost btn-sm"
                      onClick={() => {
                        markDirty()
                        setBannerImages((prev) => prev.filter((_, i) => i !== idx))
                      }}
                    >
                      Remove
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>

          <div className="session-box">
            <strong style={{ fontSize: '0.92rem' }}>Event Setup &amp; Teardown (required, applies to all sessions)</strong>
            <div className="form-row">
              <div className="form-group">
                <label>Setup Start * (on or before first session start)</label>
                <DateTime30Input
                  value={form.setup_start_datetime}
                  onChange={(val) => updateForm({ setup_start_datetime: val })}
                />
              </div>
              <div className="form-group">
                <label>Teardown End * (on or after last session end)</label>
                <DateTime30Input
                  value={form.teardown_end_datetime}
                  onChange={(val) => updateForm({ teardown_end_datetime: val })}
                />
              </div>
            </div>
          </div>

          <div>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '0.5rem' }}>
              <strong style={{ fontSize: '0.92rem' }}>Sessions (Optional for draft)</strong>
              <button
                type="button"
                className="btn btn-secondary btn-sm"
                onClick={() => {
                  markDirty()
                  setSchedules((prev) => [...prev, emptySession()])
                }}
              >
                + Add Session
              </button>
            </div>

            <div style={{ display: 'flex', flexDirection: 'column', gap: '0.75rem' }}>
              {schedules.map((s, idx) => (
                <div key={idx} className="session-box">
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                    <span className="muted">Session #{idx + 1}</span>
                    {schedules.length > 1 && (
                      <button
                        type="button"
                        className="btn btn-ghost btn-sm"
                        onClick={() => {
                          markDirty()
                          setSchedules((prev) => prev.filter((_, i) => i !== idx))
                        }}
                      >
                        Remove
                      </button>
                    )}
                  </div>
                  <div className="form-row">
                    <div className="form-group">
                      <label>Session Title</label>
                      <input value={s.session_title} onChange={(e) => updateSession(idx, 'session_title', e.target.value)} />
                    </div>
                    <div className="form-group">
                      <label>Notes</label>
                      <input value={s.notes} onChange={(e) => updateSession(idx, 'notes', e.target.value)} />
                    </div>
                  </div>
                  <div className="form-row">
                    <div className="form-group">
                      <label>Start Datetime</label>
                      <DateTime30Input
                        value={s.start_datetime}
                        onChange={(val) => updateSession(idx, 'start_datetime', val)}
                      />
                    </div>
                    <div className="form-group">
                      <label>End Datetime</label>
                      <DateTime30Input
                        value={s.end_datetime}
                        onChange={(val) => updateSession(idx, 'end_datetime', val)}
                      />
                    </div>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>

        <div className="modal-footer">
          <button type="button" className="btn btn-secondary" onClick={handleClose}>
            Close
          </button>
          <button type="button" className="btn btn-secondary" disabled={saving} onClick={() => handleSubmit(false)}>
            {saving ? 'Saving...' : 'Save as Draft'}
          </button>
          {(!event || event.status === 'draft') && (
            <button type="button" className="btn btn-primary" disabled={saving} onClick={() => handleSubmit(true)}>
              {saving ? 'Submitting...' : 'Save & Submit'}
            </button>
          )}
        </div>
      </div>
    </div>
  )
}
