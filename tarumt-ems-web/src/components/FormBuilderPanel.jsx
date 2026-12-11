/**
 * Author: [Your Full Name]
 * Module: Module 5 - Event Feedback & Evaluation Module
 * Functions: 1. Feedback Form Management, 2. Feedback Question Management
 */

import { useEffect, useState } from 'react';
import { feedbackApi } from '../services/feedbackApi';

function toLocalDatetimeInput(isoString) {
  if (!isoString) return '';
  const d = new Date(isoString);
  if (Number.isNaN(d.getTime())) return '';
  const pad = (n) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

export default function FormBuilderPanel({ selectedItem, onRefresh }) {
  const event = selectedItem?.event;
  const form = selectedItem?.feedback_form;
  const canManage = selectedItem?.can_manage;

  const [formTitle, setFormTitle] = useState('');
  const [formDesc, setFormDesc] = useState('');
  const [closesAt, setClosesAt] = useState('');

  const [qTargetType, setQTargetType] = useState('event');
  const [qText, setQText] = useState('');
  const [qType, setQType] = useState('rating');
  const [qOptions, setQOptions] = useState('Excellent, Good, Average, Poor');
  const [qRequired, setQRequired] = useState(true);
  const [editingQId, setEditingQId] = useState(null);

  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState(null);

  useEffect(() => {
    setNotice(null);
    setEditingQId(null);
    if (form) {
      setFormTitle(form.title || '');
      setFormDesc(form.description || '');
      setClosesAt(toLocalDatetimeInput(form.closes_at));
    } else if (event) {
      setFormTitle(`Post-Event Evaluation: ${event.title}`);
      setFormDesc('Please share your honest ratings and suggestions to help us improve future TAR UMT events.');
      setClosesAt('');
    }
  }, [event?.id, form?.id]);

  if (!event) {
    return <div className="card">Select an event from the left panel to manage its feedback form.</div>;
  }

  if (!canManage) {
    return (
      <div className="card alert-warning">
        <strong>Organizer / Admin Access Only (RBAC):</strong> Only the organizer of <em>{event.title}</em> or an
        administrator can create, edit, or manage feedback forms and questions.
      </div>
    );
  }

  const handleSaveForm = async (e) => {
    e.preventDefault();
    setBusy(true);
    setNotice(null);
    try {
      const payload = {
        event_id: event.id,
        title: formTitle,
        description: formDesc || null,
        closes_at: closesAt ? new Date(closesAt).toISOString() : null,
      };
      if (form) {
        await feedbackApi.updateForm(form.id, payload);
        setNotice({ type: 'success', text: 'Feedback form updated successfully.' });
      } else {
        await feedbackApi.createForm(payload);
        setNotice({ type: 'success', text: 'Feedback form created successfully! You can now add questions below.' });
      }
      await onRefresh();
    } catch (err) {
      setNotice({ type: 'error', text: err.response?.data?.message || 'Failed to save feedback form.' });
    } finally {
      setBusy(false);
    }
  };

  const handleToggleStatus = async () => {
    if (!form) return;
    setBusy(true);
    setNotice(null);
    try {
      const res = await feedbackApi.toggleFormStatus(form.id);
      setNotice({ type: 'success', text: res.data.message });
      await onRefresh();
    } catch (err) {
      setNotice({ type: 'error', text: err.response?.data?.message || 'Failed to toggle form status.' });
    } finally {
      setBusy(false);
    }
  };

  const handleDeleteForm = async () => {
    if (!form || !window.confirm('Delete this feedback form and all its questions/responses?')) return;
    setBusy(true);
    setNotice(null);
    try {
      await feedbackApi.deleteForm(form.id);
      setNotice({ type: 'success', text: 'Feedback form deleted.' });
      await onRefresh();
    } catch (err) {
      setNotice({ type: 'error', text: err.response?.data?.message || 'Failed to delete form.' });
    } finally {
      setBusy(false);
    }
  };

  const handleSaveQuestion = async (e) => {
    e.preventDefault();
    if (!form) return;
    setBusy(true);
    setNotice(null);
    try {
      const payload = {
        target_type: qTargetType,
        question_text: qText,
        question_type: qType,
        is_required: qRequired,
        options_json:
          qType === 'multiple_choice'
            ? qOptions
                .split(',')
                .map((s) => s.trim())
                .filter(Boolean)
            : null,
      };
      if (editingQId) {
        await feedbackApi.updateQuestion(editingQId, payload);
        setNotice({ type: 'success', text: 'Question updated.' });
      } else {
        await feedbackApi.addQuestion(form.id, payload);
        setNotice({ type: 'success', text: 'Question added to form.' });
      }
      setQTargetType('event');
      setQText('');
      setQType('rating');
      setQRequired(true);
      setEditingQId(null);
      await onRefresh();
    } catch (err) {
      const errs = err.response?.data?.errors;
      const firstErr = errs ? Object.values(errs).flat()[0] : null;
      setNotice({ type: 'error', text: firstErr || err.response?.data?.message || 'Failed to save question.' });
    } finally {
      setBusy(false);
    }
  };

  const handleEditQuestion = (q) => {
    setEditingQId(q.id);
    setQTargetType(q.target_type || 'event');
    setQText(q.question_text);
    setQType(q.question_type);
    setQRequired(Boolean(q.is_required));
    setQOptions(Array.isArray(q.options_json) ? q.options_json.join(', ') : '');
  };

  const handleDeleteQuestion = async (questionId) => {
    if (!window.confirm('Remove this question?')) return;
    setBusy(true);
    try {
      await feedbackApi.deleteQuestion(questionId);
      setNotice({ type: 'success', text: 'Question removed.' });
      await onRefresh();
    } catch (err) {
      setNotice({ type: 'error', text: err.response?.data?.message || 'Failed to remove question.' });
    } finally {
      setBusy(false);
    }
  };

  const handleMoveQuestion = async (index, direction) => {
    const questions = [...(form?.questions || [])];
    const target = index + direction;
    if (target < 0 || target >= questions.length) return;
    [questions[index], questions[target]] = [questions[target], questions[index]];
    setBusy(true);
    try {
      await feedbackApi.reorderQuestions(
        form.id,
        questions.map((q) => q.id)
      );
      await onRefresh();
    } catch (err) {
      setNotice({ type: 'error', text: err.response?.data?.message || 'Failed to reorder questions.' });
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="stack">
      {notice && <div className={`alert alert-${notice.type}`}>{notice.text}</div>}

      <div className="card">
        <div className="card-header">
          <div>
            <h3>{form ? 'Feedback Form Settings' : 'Create Feedback Form'}</h3>
            <p className="muted">Event: {event.title}</p>
          </div>
          {form && (() => {
            const isExpired = Boolean(form.is_expired || (form.closes_at && new Date(form.closes_at).getTime() <= Date.now()));
            const effectivelyOpen = Boolean(form.is_open) && !isExpired;
            return (
              <div className="row gap-sm">
                <span className={`badge ${effectivelyOpen ? 'badge-success' : isExpired ? 'badge-warning' : 'badge-muted'}`}>
                  {effectivelyOpen ? 'Open for Submissions' : isExpired ? 'Closed (Deadline Passed)' : 'Closed'}
                </span>
                <button type="button" className="btn btn-secondary" disabled={busy} onClick={handleToggleStatus}>
                  {form.is_open ? 'Close Form' : 'Reopen Form'}
                </button>
                <button type="button" className="btn btn-danger-outline" disabled={busy} onClick={handleDeleteForm}>
                  Delete Form
                </button>
              </div>
            );
          })()}
        </div>

        <form onSubmit={handleSaveForm} className="form-grid">
          <label className="field">
            <span>Form Title *</span>
            <input
              type="text"
              required
              minLength={3}
              maxLength={200}
              value={formTitle}
              onChange={(e) => setFormTitle(e.target.value)}
            />
          </label>
          <label className="field">
            <span>Closes At (Optional)</span>
            <input type="datetime-local" value={closesAt} onChange={(e) => setClosesAt(e.target.value)} />
            <small className="muted">Automatic deadline — submissions lock after this date &amp; time (leave blank for no deadline).</small>
          </label>
          <label className="field full-width">
            <span>Description</span>
            <textarea rows={3} value={formDesc} onChange={(e) => setFormDesc(e.target.value)} />
          </label>
          <div className="full-width">
            <button type="submit" className="btn btn-primary" disabled={busy}>
              {form ? 'Save Form Changes' : 'Create Feedback Form'}
            </button>
          </div>
        </form>
      </div>

      {form && (
        <div className="card">
          <div className="card-header">
            <div>
              <h3>Feedback Questions ({form.questions?.length || 0})</h3>
              <p className="muted">Add rating scales (1–5), multiple-choice, or open-ended text questions.</p>
            </div>
          </div>

          <div className="question-list">
            {(form.questions || []).length === 0 && (
              <p className="muted">No custom questions yet. Add your first question below.</p>
            )}
            {(form.questions || []).map((q, idx) => (
              <div key={q.id} className="question-item">
                <div className="question-main">
                  <div className="row gap-sm">
                    <span className="order-pill">Q{idx + 1}</span>
                    <strong>{q.question_text}</strong>
                  </div>
                  <div className="row gap-sm mt-xs">
                    <span className={`badge ${(q.target_type || 'event') === 'organizer' ? 'badge-role' : 'badge-success'}`}>
                      {(q.target_type || 'event') === 'organizer' ? 'For Staff → Evaluate Organizer' : 'For Participants → Evaluate Event'}
                    </span>
                    <span className="badge badge-info">{q.question_type}</span>
                    {q.is_required ? (
                      <span className="badge badge-warning">Required</span>
                    ) : (
                      <span className="badge badge-muted">Optional</span>
                    )}
                    {q.question_type === 'multiple_choice' && Array.isArray(q.options_json) && (
                      <span className="muted">Options: {q.options_json.join(' · ')}</span>
                    )}
                  </div>
                </div>
                <div className="question-actions">
                  <button
                    type="button"
                    className="btn btn-sm q-btn-icon"
                    disabled={busy || idx === 0}
                    onClick={() => handleMoveQuestion(idx, -1)}
                    title="Move Up"
                  >
                    ↑
                  </button>
                  <button
                    type="button"
                    className="btn btn-sm q-btn-icon"
                    disabled={busy || idx === form.questions.length - 1}
                    onClick={() => handleMoveQuestion(idx, 1)}
                    title="Move Down"
                  >
                    ↓
                  </button>
                  <button
                    type="button"
                    className="btn btn-sm q-btn-text"
                    disabled={busy}
                    onClick={() => handleEditQuestion(q)}
                  >
                    Edit
                  </button>
                  <button
                    type="button"
                    className="btn btn-sm btn-danger-outline q-btn-text"
                    disabled={busy}
                    onClick={() => handleDeleteQuestion(q.id)}
                  >
                    Delete
                  </button>
                </div>
              </div>
            ))}
          </div>

          <hr className="divider" />

          <form onSubmit={handleSaveQuestion} className="form-grid">
            <h4 className="full-width">{editingQId ? 'Edit Question' : 'Add New Question'}</h4>
            <label className="field full-width">
              <span>Question Text *</span>
              <input
                type="text"
                required
                minLength={3}
                maxLength={500}
                placeholder="e.g., How satisfied were you with the event venue?"
                value={qText}
                onChange={(e) => setQText(e.target.value)}
              />
            </label>
            <label className="field">
              <span>Target Audience / Evaluation Type</span>
              <select value={qTargetType} onChange={(e) => setQTargetType(e.target.value)}>
                <option value="event">Event Feedback (for Participants / Students)</option>
                <option value="organizer">Organizer Evaluation (for Staff)</option>
              </select>
            </label>
            <label className="field">
              <span>Question Type</span>
              <select value={qType} onChange={(e) => setQType(e.target.value)}>
                <option value="rating">Rating (1–5 Stars)</option>
                <option value="multiple_choice">Multiple Choice</option>
                <option value="text">Open-Ended Text</option>
              </select>
            </label>
            <label className="field checkbox-field">
              <input type="checkbox" checked={qRequired} onChange={(e) => setQRequired(e.target.checked)} />
              <span>Required Question</span>
            </label>
            {qType === 'multiple_choice' && (
              <label className="field full-width">
                <span>Options (comma-separated, at least 2) *</span>
                <input
                  type="text"
                  required
                  value={qOptions}
                  onChange={(e) => setQOptions(e.target.value)}
                  placeholder="Option A, Option B, Option C"
                />
              </label>
            )}
            <div className="full-width row gap-sm">
              <button type="submit" className="btn btn-primary" disabled={busy}>
                {editingQId ? 'Update Question' : 'Add Question'}
              </button>
              {editingQId && (
                <button
                  type="button"
                  className="btn btn-secondary"
                  onClick={() => {
                    setEditingQId(null);
                    setQText('');
                    setQType('rating');
                  }}
                >
                  Cancel Edit
                </button>
              )}
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
