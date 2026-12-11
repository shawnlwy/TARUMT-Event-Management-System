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

export default function FormBuilderPanel({ selectedItem, currentUser, onRefresh }) {
  const event = selectedItem?.event;
  const form = selectedItem?.feedback_form;
  const canManage = selectedItem?.can_manage;
  const roleName = (typeof currentUser?.role === 'string' ? currentUser.role : currentUser?.role?.name || '').toLowerCase();
  const isAdmin = roleName === 'admin';

  const [formTitle, setFormTitle] = useState('');
  const [formDesc, setFormDesc] = useState('');
  const [closesAt, setClosesAt] = useState('');

  // Inline Edit state for an existing question
  const [editingQId, setEditingQId] = useState(null);
  const [editTargetType, setEditTargetType] = useState('event');
  const [editText, setEditText] = useState('');
  const [editType, setEditType] = useState('rating');
  const [editOptions, setEditOptions] = useState('');
  const [editRequired, setEditRequired] = useState(true);

  // Collapsible Add New Question state (toggled by + button)
  const [showAddForm, setShowAddForm] = useState(false);
  const [newTargetType, setNewTargetType] = useState('event');
  const [newText, setNewText] = useState('');
  const [newType, setNewType] = useState('rating');
  const [newOptions, setNewOptions] = useState('Excellent, Good, Average, Poor');
  const [newRequired, setNewRequired] = useState(true);

  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState(null);

  useEffect(() => {
    setNotice(null);
    setEditingQId(null);
    setShowAddForm(false);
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

  const openInlineEdit = (q) => {
    if (editingQId === q.id) {
      setEditingQId(null);
      return;
    }
    setShowAddForm(false);
    setEditingQId(q.id);
    setEditTargetType(q.target_type || 'event');
    setEditText(q.question_text);
    setEditType(q.question_type);
    setEditRequired(Boolean(q.is_required));
    setEditOptions(Array.isArray(q.options_json) ? q.options_json.join(', ') : 'Excellent, Good, Average, Poor');
  };

  const handleUpdateQuestion = async (e) => {
    e.preventDefault();
    if (!editingQId) return;
    setBusy(true);
    setNotice(null);
    try {
      const payload = {
        target_type: isAdmin ? editTargetType : 'event',
        question_text: editText,
        question_type: editType,
        is_required: editRequired,
        options_json:
          editType === 'multiple_choice'
            ? editOptions
                .split(',')
                .map((s) => s.trim())
                .filter(Boolean)
            : null,
      };
      await feedbackApi.updateQuestion(editingQId, payload);
      setNotice({ type: 'success', text: 'Question updated.' });
      setEditingQId(null);
      await onRefresh();
    } catch (err) {
      const errs = err.response?.data?.errors;
      const firstErr = errs ? Object.values(errs).flat()[0] : null;
      setNotice({ type: 'error', text: firstErr || err.response?.data?.message || 'Failed to update question.' });
    } finally {
      setBusy(false);
    }
  };

  const handleAddQuestion = async (e) => {
    e.preventDefault();
    if (!form) return;
    setBusy(true);
    setNotice(null);
    try {
      const payload = {
        target_type: isAdmin ? newTargetType : 'event',
        question_text: newText,
        question_type: newType,
        is_required: newRequired,
        options_json:
          newType === 'multiple_choice'
            ? newOptions
                .split(',')
                .map((s) => s.trim())
                .filter(Boolean)
            : null,
      };
      await feedbackApi.addQuestion(form.id, payload);
      setNotice({ type: 'success', text: 'Question added to form.' });
      setNewTargetType('event');
      setNewText('');
      setNewType('rating');
      setNewOptions('Excellent, Good, Average, Poor');
      setNewRequired(true);
      setShowAddForm(false);
      await onRefresh();
    } catch (err) {
      const errs = err.response?.data?.errors;
      const firstErr = errs ? Object.values(errs).flat()[0] : null;
      setNotice({ type: 'error', text: firstErr || err.response?.data?.message || 'Failed to add question.' });
    } finally {
      setBusy(false);
    }
  };

  const handleDeleteQuestion = async (questionId) => {
    if (!window.confirm('Remove this question?')) return;
    setBusy(true);
    try {
      await feedbackApi.deleteQuestion(questionId);
      if (editingQId === questionId) setEditingQId(null);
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

  const toggleAddForm = () => {
    setEditingQId(null);
    setShowAddForm((prev) => !prev);
  };

  const handleSyncOrganizerDefaults = async () => {
    if (!form || !isAdmin) return;
    setBusy(true);
    setNotice(null);
    try {
      const res = await feedbackApi.syncOrganizerDefaults(form.id);
      setNotice({ type: 'success', text: res.data.message });
      await onRefresh();
    } catch (err) {
      setNotice({ type: 'error', text: err.response?.data?.message || 'Failed to sync default organizer questions.' });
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
          {form &&
            (() => {
              const isExpired = Boolean(
                form.is_expired || (form.closes_at && new Date(form.closes_at).getTime() <= Date.now())
              );
              const effectivelyOpen = Boolean(form.is_open) && !isExpired;
              return (
                <div className="row gap-sm">
                  <span
                    className={`badge ${
                      effectivelyOpen ? 'badge-success' : isExpired ? 'badge-warning' : 'badge-muted'
                    }`}
                  >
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
            <small className="muted">
              Automatic deadline — submissions lock after this date &amp; time (leave blank for no deadline).
            </small>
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
              <h3>
                {isAdmin
                  ? `Feedback & Organizer Evaluation Questions (${form.questions?.length || 0})`
                  : `Event Feedback Questions (${form.questions?.length || 0})`}
              </h3>
              <p className="muted">
                {isAdmin
                  ? 'Admin can manage both Participant Event Feedback questions and fixed Staff Organizer Evaluation questions.'
                  : 'Create and manage Participant Event Feedback questions. Staff Organizer Evaluation questions are fixed and managed by Admin only.'}
              </p>
            </div>
            <div className="row gap-sm">
              {isAdmin && (
                <button
                  type="button"
                  className="btn btn-secondary"
                  disabled={busy}
                  onClick={handleSyncOrganizerDefaults}
                  title="Save these Organizer Evaluation questions as the fixed default for all events"
                >
                  Apply Organizer Questions to All Events
                </button>
              )}
              <button
                type="button"
                className={`btn btn-add-question ${showAddForm ? 'btn-secondary' : 'btn-primary'}`}
                disabled={busy}
                onClick={toggleAddForm}
                title={showAddForm ? 'Close Add Question Form' : 'Add New Question'}
              >
                {showAddForm ? '× Close' : '+'}
              </button>
            </div>
          </div>

          <div className="question-list">
            {(form.questions || []).length === 0 && (
              <p className="muted">No custom questions yet. Click the + button to add your first question.</p>
            )}
            {(form.questions || []).map((q, idx) => {
              const isEditing = editingQId === q.id;
              return (
                <div key={q.id} className={`question-item ${isEditing ? 'question-item-editing' : ''}`}>
                  <div className="question-item-top">
                    <div className="question-main">
                      <div className="question-title-row">
                        <span className="order-pill">Q{idx + 1}</span>
                        <strong>{q.question_text}</strong>
                      </div>
                      <div className="row gap-sm mt-xs">
                        <span
                          className={`badge ${
                            (q.target_type || 'event') === 'organizer' ? 'badge-role' : 'badge-success'
                          }`}
                        >
                          {(q.target_type || 'event') === 'organizer'
                            ? 'For Staff → Evaluate Organizer'
                            : 'For Participants → Evaluate Event'}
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
                        className={`btn btn-sm q-btn-text ${isEditing ? 'btn-primary' : ''}`}
                        disabled={busy}
                        onClick={() => openInlineEdit(q)}
                      >
                        {isEditing ? 'Close' : 'Edit'}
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

                  {isEditing && (
                    <form onSubmit={handleUpdateQuestion} className="inline-edit-form form-grid">
                      <label className="field full-width">
                        <span>Question Text *</span>
                        <input
                          type="text"
                          required
                          minLength={3}
                          maxLength={500}
                          value={editText}
                          onChange={(e) => setEditText(e.target.value)}
                        />
                      </label>
                      {isAdmin && (
                        <label className="field">
                          <span>Target Audience / Evaluation Type</span>
                          <select value={editTargetType} onChange={(e) => setEditTargetType(e.target.value)}>
                            <option value="event">Event Feedback (for Participants / Students)</option>
                            <option value="organizer">Organizer Evaluation (for Staff — Admin Only)</option>
                          </select>
                        </label>
                      )}
                      <label className={`field ${!isAdmin ? 'full-width' : ''}`}>
                        <span>Question Type</span>
                        <select value={editType} onChange={(e) => setEditType(e.target.value)}>
                          <option value="rating">Rating (1–5 Stars)</option>
                          <option value="multiple_choice">Multiple Choice</option>
                          <option value="text">Open-Ended Text</option>
                        </select>
                      </label>
                      {editType === 'multiple_choice' && (
                        <label className="field full-width">
                          <span>Options (comma-separated, at least 2) *</span>
                          <input
                            type="text"
                            required
                            value={editOptions}
                            onChange={(e) => setEditOptions(e.target.value)}
                            placeholder="Option A, Option B, Option C"
                          />
                        </label>
                      )}
                      <label className="field checkbox-field full-width">
                        <input
                          type="checkbox"
                          checked={editRequired}
                          onChange={(e) => setEditRequired(e.target.checked)}
                        />
                        <span>Required Question</span>
                      </label>
                      <div className="full-width row gap-sm">
                        <button type="submit" className="btn btn-primary" disabled={busy}>
                          Save Question
                        </button>
                        <button
                          type="button"
                          className="btn btn-secondary"
                          disabled={busy}
                          onClick={() => setEditingQId(null)}
                        >
                          Cancel
                        </button>
                      </div>
                    </form>
                  )}
                </div>
              );
            })}
          </div>

          {showAddForm ? (
            <form onSubmit={handleAddQuestion} className="add-question-panel form-grid">
              <h4 className="full-width">Add New Question</h4>
              <label className="field full-width">
                <span>Question Text *</span>
                <input
                  type="text"
                  required
                  minLength={3}
                  maxLength={500}
                  placeholder="e.g., How satisfied were you with the event venue?"
                  value={newText}
                  onChange={(e) => setNewText(e.target.value)}
                  autoFocus
                />
              </label>
              {isAdmin && (
                <label className="field">
                  <span>Target Audience / Evaluation Type</span>
                  <select value={newTargetType} onChange={(e) => setNewTargetType(e.target.value)}>
                    <option value="event">Event Feedback (for Participants / Students)</option>
                    <option value="organizer">Organizer Evaluation (for Staff — Admin Only)</option>
                  </select>
                </label>
              )}
              <label className={`field ${!isAdmin ? 'full-width' : ''}`}>
                <span>Question Type</span>
                <select value={newType} onChange={(e) => setNewType(e.target.value)}>
                  <option value="rating">Rating (1–5 Stars)</option>
                  <option value="multiple_choice">Multiple Choice</option>
                  <option value="text">Open-Ended Text</option>
                </select>
              </label>
              {newType === 'multiple_choice' && (
                <label className="field full-width">
                  <span>Options (comma-separated, at least 2) *</span>
                  <input
                    type="text"
                    required
                    value={newOptions}
                    onChange={(e) => setNewOptions(e.target.value)}
                    placeholder="Option A, Option B, Option C"
                  />
                </label>
              )}
              <label className="field checkbox-field full-width">
                <input
                  type="checkbox"
                  checked={newRequired}
                  onChange={(e) => setNewRequired(e.target.checked)}
                />
                <span>Required Question</span>
              </label>
              <div className="full-width row gap-sm">
                <button type="submit" className="btn btn-primary" disabled={busy}>
                  Add Question
                </button>
                <button
                  type="button"
                  className="btn btn-secondary"
                  disabled={busy}
                  onClick={() => setShowAddForm(false)}
                >
                  Cancel
                </button>
              </div>
            </form>
          ) : (
            <div className="add-question-footer">
              <button
                type="button"
                className="btn btn-add-circle"
                disabled={busy}
                onClick={toggleAddForm}
                title="Add New Question"
                aria-label="Add New Question"
              >
                +
              </button>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
