import { useState } from 'react'
import api, { getErrorMessage, toInputDateTime } from '../api/client'

const emptySession = () => ({
  session_title: '',
  setup_start_datetime: '',
  start_datetime: '',
  end_datetime: '',
  teardown_end_datetime: '',
  notes: '',
})

export default function EventFormModal({ event, categories, seriesList, onClose, onSaved, notify }) {
  const isEdit = Boolean(event)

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
          max_capacity: event.max_capacity ?? '',
          registration_deadline: toInputDateTime(event.registration_deadline),
        }
      : {
          category_id: categories.length ? String(categories[0].id) : '',
          series_id: '',
          new_series_name: '',
          new_series_description: '',
          edition_label: '',
          title: '',
          description: '',
          banner_url: '',
          requires_registration: true,
          max_capacity: '',
          registration_deadline: '',
        }
  )
  const [schedules, setSchedules] = useState(() =>
    event?.schedules?.length
      ? event.schedules.map((s) => ({
          session_title: s.session_title || '',
          setup_start_datetime: toInputDateTime(s.setup_start_datetime),
          start_datetime: toInputDateTime(s.start_datetime),
          end_datetime: toInputDateTime(s.end_datetime),
          teardown_end_datetime: toInputDateTime(s.teardown_end_datetime),
          notes: s.notes || '',
        }))
      : [emptySession()]
  )
  const [error, setError] = useState('')
  const [saving, setSaving] = useState(false)

  const updateSession = (idx, field, value) => {
    setSchedules((prev) => prev.map((s, i) => (i === idx ? { ...s, [field]: value } : s)))
  }

  const handleSubmit = async (submitNow) => {
    setError('')
    setSaving(true)
    try {
      const payload = {
        category_id: Number(form.category_id),
        title: form.title,
        description: form.description,
        banner_url: form.banner_url || null,
        requires_registration: form.requires_registration,
        max_capacity: form.requires_registration && form.max_capacity ? Number(form.max_capacity) : null,
        registration_deadline: form.requires_registration && form.registration_deadline ? form.registration_deadline : null,
        edition_label: form.edition_label || null,
        submit_now: submitNow,
        schedules: schedules.map((s) => ({
          session_title: s.session_title,
          setup_start_datetime: s.setup_start_datetime || null,
          start_datetime: s.start_datetime,
          end_datetime: s.end_datetime,
          teardown_end_datetime: s.teardown_end_datetime || null,
          notes: s.notes || null,
        })),
      }

      if (!isEdit) {
        if (form.new_series_name.trim()) {
          payload.new_series_name = form.new_series_name.trim()
          payload.new_series_description = form.new_series_description || null
        } else if (form.series_id) {
          payload.series_id = Number(form.series_id)
        }
        await api.post('/events', payload)
        notify(submitNow ? 'Event created and submitted for approval.' : 'Event draft created.')
      } else {
        await api.put(`/events/${event.id}`, payload)
        notify('Event updated successfully.')
      }
      onSaved()
    } catch (err) {
      setError(getErrorMessage(err, 'Failed to save event.'))
    } finally {
      setSaving(false)
    }
  }

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div className="modal modal-lg" onClick={(e) => e.stopPropagation()}>
        <div className="modal-header">
          <h3>{isEdit ? `Edit Event: ${event.title}` : 'Propose New Event'}</h3>
          <button className="btn btn-ghost btn-sm" onClick={onClose}>
            ✕
          </button>
        </div>

        <div className="modal-body">
          {error && <div className="alert alert-error">{error}</div>}

          <div className="form-row">
            <div className="form-group">
              <label>Title *</label>
              <input value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value })} required />
            </div>
            <div className="form-group">
              <label>Category *</label>
              <select value={form.category_id} onChange={(e) => setForm({ ...form, category_id: e.target.value })} required>
                <option value="">Select category</option>
                {categories.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="form-group">
            <label>Description * (min 20 chars)</label>
            <textarea rows={3} value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })} required />
          </div>

          <div className="form-row">
            <div className="form-group">
              <label>Registration Type</label>
              <select
                value={form.requires_registration ? '1' : '0'}
                onChange={(e) => setForm({ ...form, requires_registration: e.target.value === '1' })}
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
                    onChange={(e) => setForm({ ...form, max_capacity: e.target.value })}
                  />
                </div>
                <div className="form-group">
                  <label>Registration Deadline</label>
                  <input
                    type="datetime-local"
                    value={form.registration_deadline}
                    onChange={(e) => setForm({ ...form, registration_deadline: e.target.value })}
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
                    onChange={(e) => setForm({ ...form, series_id: e.target.value })}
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
                    onChange={(e) => setForm({ ...form, new_series_name: e.target.value })}
                  />
                </div>
                <div className="form-group">
                  <label>Edition Label</label>
                  <input
                    placeholder="e.g. Vol. 1 / 2026"
                    value={form.edition_label}
                    onChange={(e) => setForm({ ...form, edition_label: e.target.value })}
                  />
                </div>
              </div>
            </div>
          )}

          <div>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '0.5rem' }}>
              <strong style={{ fontSize: '0.92rem' }}>Schedules &amp; Setup/Teardown Buffer</strong>
              <button
                type="button"
                className="btn btn-secondary btn-sm"
                onClick={() => setSchedules((prev) => [...prev, emptySession()])}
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
                        onClick={() => setSchedules((prev) => prev.filter((_, i) => i !== idx))}
                      >
                        Remove
                      </button>
                    )}
                  </div>
                  <div className="form-row">
                    <div className="form-group">
                      <label>Session Title *</label>
                      <input
                        value={s.session_title}
                        onChange={(e) => updateSession(idx, 'session_title', e.target.value)}
                        required
                      />
                    </div>
                    <div className="form-group">
                      <label>Notes</label>
                      <input value={s.notes} onChange={(e) => updateSession(idx, 'notes', e.target.value)} />
                    </div>
                  </div>
                  <div className="form-row">
                    <div className="form-group">
                      <label>Setup Start (≤ Start)</label>
                      <input
                        type="datetime-local"
                        value={s.setup_start_datetime}
                        onChange={(e) => updateSession(idx, 'setup_start_datetime', e.target.value)}
                      />
                    </div>
                    <div className="form-group">
                      <label>Start Datetime *</label>
                      <input
                        type="datetime-local"
                        value={s.start_datetime}
                        onChange={(e) => updateSession(idx, 'start_datetime', e.target.value)}
                        required
                      />
                    </div>
                    <div className="form-group">
                      <label>End Datetime *</label>
                      <input
                        type="datetime-local"
                        value={s.end_datetime}
                        onChange={(e) => updateSession(idx, 'end_datetime', e.target.value)}
                        required
                      />
                    </div>
                    <div className="form-group">
                      <label>Teardown End (≥ End)</label>
                      <input
                        type="datetime-local"
                        value={s.teardown_end_datetime}
                        onChange={(e) => updateSession(idx, 'teardown_end_datetime', e.target.value)}
                      />
                    </div>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>

        <div className="modal-footer">
          <button type="button" className="btn btn-secondary" onClick={onClose}>
            Cancel
          </button>
          <button type="button" className="btn btn-secondary" disabled={saving} onClick={() => handleSubmit(false)}>
            {saving ? 'Saving...' : isEdit ? 'Save Changes' : 'Save as Draft'}
          </button>
          {!isEdit && (
            <button type="button" className="btn btn-primary" disabled={saving} onClick={() => handleSubmit(true)}>
              {saving ? 'Submitting...' : 'Create & Submit'}
            </button>
          )}
        </div>
      </div>
    </div>
  )
}
