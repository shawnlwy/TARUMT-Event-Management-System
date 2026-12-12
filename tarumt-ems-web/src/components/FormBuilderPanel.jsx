/**
 * Author: [Your Full Name]
 * Module: Module 5 - Event Feedback & Evaluation Module
 * Functions: 1. Feedback Form Management, 2. Feedback Question Management
 * Enhancements:
 *   - Organizer-only Shareable Feedback QR Code (BaconQrCode) & Copy Direct Link
 *   - Live Form Preview Mode (for both Organizer Event Feedback & Admin Organizer Evaluation)
 *   - Locked Fixed 5-Star Rating card, inline question edit, collapsible + Add Question button
 */

import { useEffect, useState } from 'react';
import { feedbackApi } from '../services/feedbackApi';
import StarRating from './StarRating';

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
  const managedTargetType = isAdmin ? 'organizer' : 'event';

  const managedQuestions = (form?.questions || []).filter(
    (q) => (q.target_type || 'event') === managedTargetType
  );

  const [formTitle, setFormTitle] = useState('');
  const [formDesc, setFormDesc] = useState('');
  const [closesAt, setClosesAt] = useState('');

  // Shareable QR Code (Organizer ONLY) + Clickable Event Details Modal
  const [qrData, setQrData] = useState(null);
  const [qrLoading, setQrLoading] = useState(false);
  const [copiedLink, setCopiedLink] = useState(false);
  const [showQrModal, setShowQrModal] = useState(false);

  // Live Form Preview Mode
  const [previewMode, setPreviewMode] = useState(false);
  const [previewRating, setPreviewRating] = useState(4);

  // Inline Edit state
  const [editingQId, setEditingQId] = useState(null);
  const [editText, setEditText] = useState('');
  const [editType, setEditType] = useState('rating');
  const [editOptions, setEditOptions] = useState('');
  const [editRequired, setEditRequired] = useState(true);

  // Collapsible Add New Question state (toggled by + button)
  const [showAddForm, setShowAddForm] = useState(false);
  const [newText, setNewText] = useState('');
  const [newType, setNewType] = useState('rating');
  const [newOptions, setNewOptions] = useState('Exceeds Expectations, Meets Expectations, Needs Improvement, Unsatisfactory');
  const [newRequired, setNewRequired] = useState(true);

  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState(null);

  useEffect(() => {
    setNotice(null);
    setEditingQId(null);
    setShowAddForm(false);
    setPreviewMode(false);
    setQrData(null);
    setCopiedLink(false);
    setShowQrModal(false);
    setNewOptions(
      isAdmin
        ? 'Exceeds Expectations, Meets Expectations, Needs Minor Improvement, Unsatisfactory'
        : 'Excellent, Good, Average, Poor'
    );
    if (form) {
      setFormTitle(form.title || '');
      setFormDesc(form.description || '');
      setClosesAt(toLocalDatetimeInput(form.closes_at));
    } else if (event) {
      setFormTitle(`Post-Event Evaluation: ${event.title}`);
      setFormDesc('Please share your honest ratings and suggestions to help us improve future TAR UMT events.');
      setClosesAt('');
    }
  }, [event?.id, form?.id, isAdmin]);

  // Fetch shareable QR code for Organizer whenever a form is selected
  useEffect(() => {
    if (!form || isAdmin || !canManage) {
      setQrData(null);
      return;
    }
    setQrLoading(true);
    feedbackApi
      .getFormQrCode(form.id)
      .then((res) => setQrData(res.data.data))
      .catch(() => setQrData(null))
      .finally(() => setQrLoading(false));
  }, [form?.id, isAdmin, canManage]);

  // Close QR modal on Escape key
  useEffect(() => {
    if (!showQrModal) return undefined;
    const onKeyDown = (e) => {
      if (e.key === 'Escape') setShowQrModal(false);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [showQrModal]);

  if (!event) {
    return <div className="card">Select an event from the left panel to manage questions.</div>;
  }

  if (!canManage) {
    return (
      <div className="card alert-warning">
        <strong>Organizer / Admin Access Only (RBAC):</strong> Only the organizer of <em>{event.title}</em> or an
        administrator can manage feedback questions.
      </div>
    );
  }

  const handleSaveForm = async (e) => {
    e.preventDefault();
    if (isAdmin) return;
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
    if (!form || isAdmin) return;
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
    if (!form || isAdmin || !window.confirm('Delete this feedback form and all its questions/responses?')) return;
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

  const handleCopyShareLink = async () => {
    if (!qrData?.share_url) return;
    try {
      await navigator.clipboard.writeText(qrData.share_url);
      setCopiedLink(true);
      setTimeout(() => setCopiedLink(false), 2500);
    } catch {
      setNotice({ type: 'error', text: 'Could not copy automatically — please copy the link manually.' });
    }
  };

  const handleDownloadQrSvg = () => {
    if (!qrData?.qr_svg) return;
    const blob = new Blob([qrData.qr_svg], { type: 'image/svg+xml;charset=utf-8' });
    const url = window.URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.setAttribute('download', `feedback_qr_event_${event.id}.svg`);
    document.body.appendChild(link);
    link.click();
    link.remove();
    window.URL.revokeObjectURL(url);
  };

  const openInlineEdit = (q) => {
    if (editingQId === q.id) {
      setEditingQId(null);
      return;
    }
    setShowAddForm(false);
    setEditingQId(q.id);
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
        target_type: managedTargetType,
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
        target_type: managedTargetType,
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
      setNotice({ type: 'success', text: 'Question added.' });
      setNewText('');
      setNewType('rating');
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
    const questions = [...managedQuestions];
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
    setPreviewMode(false);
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

      {/* Organizer-only: Event Feedback Form Settings */}
      {!isAdmin && (
        <div className="card">
          <div className="card-header">
            <div>
              <h3>{form ? 'Event Feedback Form Settings' : 'Create Event Feedback Form'}</h3>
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
                Automatic deadline — participant submissions lock after this date &amp; time (leave blank for no deadline).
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
      )}

      {/* Feature #4: Organizer-Only Shareable Feedback QR Code & Copy Direct Link */}
      {!isAdmin && form && (
        <div className="card">
          <div className="card-header">
            <div>
              <h3>Share Feedback Form (QR Code &amp; Direct Link)</h3>
              <p className="muted">
                Display this QR code on your closing slide so checked-in participants can scan directly to submit feedback.
              </p>
            </div>
          </div>

          {qrLoading ? (
            <p className="muted">Generating QR code...</p>
          ) : qrData ? (
            <div className="m5-qr-share-box">
              <button
                type="button"
                className="m5-qr-preview m5-qr-clickable"
                aria-label="Click to enlarge QR code and view event details"
                title="Click to enlarge QR code & event details"
                onClick={() => setShowQrModal(true)}
              >
                <span dangerouslySetInnerHTML={{ __html: qrData.qr_svg }} />
                <span className="m5-qr-click-hint">Click to enlarge</span>
              </button>
              <div className="m5-qr-details">
                <span className="field-label">Direct Feedback Link</span>
                <input type="text" readOnly value={qrData.share_url} onFocus={(e) => e.target.select()} />
                <div className="row gap-sm mt-sm">
                  <button type="button" className="btn btn-primary btn-sm" onClick={handleCopyShareLink}>
                    {copiedLink ? '✓ Link Copied!' : 'Copy Direct Link'}
                  </button>
                  <button type="button" className="btn btn-secondary btn-sm" onClick={handleDownloadQrSvg}>
                    Download QR (.svg)
                  </button>
                  <button type="button" className="btn btn-secondary btn-sm" onClick={() => setShowQrModal(true)}>
                    Show QR Popup
                  </button>
                </div>
                <small className="muted mt-xs" style={{ display: 'block' }}>
                  Click the QR code to display a full popup with event details. Unauthenticated users who scan the QR
                  will sign in first and be redirected straight to this feedback form.
                </small>
              </div>
            </div>
          ) : (
            <p className="muted">Unable to generate QR code right now.</p>
          )}
        </div>
      )}

      {/* Clickable QR Code & Event Details Popup Modal */}
      {showQrModal && qrData && form && (
        <div
          className="m5-modal-backdrop"
          role="dialog"
          aria-modal="true"
          aria-labelledby="m5-qr-modal-title"
          onClick={() => setShowQrModal(false)}
        >
          <div className="m5-modal-card" onClick={(e) => e.stopPropagation()}>
            <div className="card-header mb-2">
              <div>
                <h3 id="m5-qr-modal-title">{event.title}</h3>
                <div className="row gap-xs mt-xs">
                  {event.category && <span className="badge badge-info">{event.category}</span>}
                  {event.status && (
                    <span className={`badge ${event.status === 'completed' ? 'badge-success' : 'badge-warning'}`}>
                      {event.status.replace(/_/g, ' ').replace(/\b\w/g, (c) => c.toUpperCase())}
                    </span>
                  )}
                  <span className={`badge ${form.is_effectively_open ? 'badge-success' : 'badge-muted'}`}>
                    {form.is_effectively_open ? 'Feedback Open' : form.is_expired ? 'Deadline Passed' : 'Feedback Closed'}
                  </span>
                </div>
              </div>
              <button
                type="button"
                className="btn btn-secondary btn-sm"
                aria-label="Close QR popup"
                onClick={() => setShowQrModal(false)}
              >
                ✕ Close
              </button>
            </div>

            <div className="m5-qr-modal-body">
              <div
                className="m5-qr-preview m5-qr-preview-large"
                aria-label="Enlarged feedback form QR code"
                dangerouslySetInnerHTML={{ __html: qrData.qr_svg }}
              />

              <div className="m5-qr-modal-meta">
                <div className="m5-detail-row">
                  <span className="m5-detail-label">Feedback Form</span>
                  <strong>{form.title}</strong>
                </div>
                <div className="m5-detail-row">
                  <span className="m5-detail-label">Organizer</span>
                  <span>{event.organizer_name || 'TAR UMT Organizer'}</span>
                </div>
                <div className="m5-detail-row">
                  <span className="m5-detail-label">Event Date &amp; Time</span>
                  <span>
                    {event.start_datetime
                      ? `${new Date(event.start_datetime).toLocaleString()}${
                          event.end_datetime ? ` – ${new Date(event.end_datetime).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}` : ''
                        }`
                      : event.event_date
                      ? new Date(event.event_date).toLocaleDateString()
                      : 'TBA'}
                  </span>
                </div>
                <div className="m5-detail-row">
                  <span className="m5-detail-label">Feedback Deadline</span>
                  <span>{form.closes_at ? new Date(form.closes_at).toLocaleString() : 'No deadline set'}</span>
                </div>
                {event.description && (
                  <div className="m5-detail-row">
                    <span className="m5-detail-label">Event Overview</span>
                    <span className="muted">{event.description}</span>
                  </div>
                )}
              </div>
            </div>

            <div className="mt-sm">
              <span className="field-label">Direct Feedback Link</span>
              <input type="text" readOnly value={qrData.share_url} onFocus={(e) => e.target.select()} />
              <div className="row gap-sm mt-sm">
                <button type="button" className="btn btn-primary btn-sm" onClick={handleCopyShareLink}>
                  {copiedLink ? '✓ Link Copied!' : 'Copy Direct Link'}
                </button>
                <button type="button" className="btn btn-secondary btn-sm" onClick={handleDownloadQrSvg}>
                  Download QR (.svg)
                </button>
              </div>
              <small className="muted mt-xs" style={{ display: 'block' }}>
                Scan with your phone or open the link. If not signed in, you will be directed to the TAR UMT EMS login
                page and automatically taken to this event&apos;s feedback form after logging in.
              </small>
            </div>
          </div>
        </div>
      )}

      {/* Admin notice if selected event has no form yet */}
      {isAdmin && !form && (
        <div className="card">
          <h3>Organizer Evaluation Questions (Admin Managed)</h3>
          <p className="muted mt-xs">
            <strong>{event.title}</strong> does not have an evaluation form yet. Select an event with an existing form
            to edit and sync the default Organizer Evaluation questions.
          </p>
        </div>
      )}

      {/* Questions Card OR Feature #6 Live Form Preview Mode */}
      {form && (
        <div className="card">
          <div className="card-header">
            <div>
              <h3>
                {previewMode
                  ? isAdmin
                    ? 'Live Preview — Staff Organizer Evaluation Form'
                    : 'Live Preview — Participant Event Feedback Form'
                  : isAdmin
                  ? `Organizer Evaluation Questions (${managedQuestions.length})`
                  : `Event Feedback Questions (${managedQuestions.length})`}
              </h3>
              <p className="muted">
                {previewMode
                  ? 'Interactive preview of exactly what respondents see (submissions are disabled in preview mode).'
                  : isAdmin
                  ? `Event: ${event.title} · Admin manages the fixed Organizer Evaluation questions answered by approved event staff after the event ends.`
                  : 'Create and manage Participant Event Feedback questions. Staff Organizer Evaluation questions are fixed and managed by Admin only.'}
              </p>
            </div>
            <div className="row gap-sm">
              <button
                type="button"
                className={`btn ${previewMode ? 'btn-primary' : 'btn-secondary'}`}
                onClick={() => {
                  setPreviewMode((p) => !p);
                  setShowAddForm(false);
                  setEditingQId(null);
                }}
              >
                {previewMode ? '← Back to Editor' : 'Preview Form'}
              </button>
              {!previewMode && isAdmin && (
                <button
                  type="button"
                  className="btn btn-secondary"
                  disabled={busy}
                  onClick={handleSyncOrganizerDefaults}
                  title="Save these Organizer Evaluation questions as the fixed default for all events"
                >
                  Apply to All Events
                </button>
              )}
              {!previewMode && (
                <button
                  type="button"
                  className={`btn btn-add-question ${showAddForm ? 'btn-secondary' : 'btn-primary'}`}
                  disabled={busy}
                  onClick={toggleAddForm}
                  title={showAddForm ? 'Close Add Question Form' : 'Add New Question'}
                >
                  {showAddForm ? '× Close' : '+'}
                </button>
              )}
            </div>
          </div>

          {previewMode ? (
            <div className="m5-preview-box stack">
              <div className="alert alert-warning">
                <strong>Preview Mode:</strong> This shows the live layout for{' '}
                {isAdmin ? 'Approved Event Staff (evaluating the organizer)' : 'Checked-in Event Participants'}.
              </div>

              <div className="rating-box">
                <div className="row-between">
                  <label className="field-label">
                    {isAdmin
                      ? `Overall Organizer Rating (${event.organizer_name}) *`
                      : 'Overall Event Rating *'}
                  </label>
                  <span className="badge badge-warning">Fixed · Required (1–5 ★)</span>
                </div>
                <div className="row gap-md mt-xs">
                  <StarRating value={previewRating} onChange={setPreviewRating} size="lg" />
                  <span className="muted">{previewRating} / 5</span>
                </div>
              </div>

              {managedQuestions.map((q, idx) => (
                <div key={q.id} className="question-answer-box">
                  <label className="field-label">
                    Q{idx + 1}. {q.question_text} {q.is_required && <span className="req">*</span>}
                  </label>
                  {q.question_type === 'rating' && (
                    <div className="mt-xs">
                      <StarRating value={0} readOnly />
                    </div>
                  )}
                  {q.question_type === 'multiple_choice' && (
                    <div className="radio-group mt-xs">
                      {(q.options_json || []).map((opt) => (
                        <label key={opt} className="radio-option">
                          <input type="radio" name={`preview_${q.id}`} disabled />
                          <span>{opt}</span>
                        </label>
                      ))}
                    </div>
                  )}
                  {q.question_type === 'text' && (
                    <textarea rows={2} className="mt-xs" disabled placeholder="Respondent text answer..." />
                  )}
                </div>
              ))}

              <label className="field">
                <span>Additional Comments (Optional)</span>
                <textarea rows={2} disabled placeholder="Optional written comments..." />
              </label>

              <label className="field checkbox-field">
                <input type="checkbox" disabled />
                <span>Submit anonymously (hide my name &amp; university ID from the organizer)</span>
              </label>

              <div>
                <button type="button" className="btn btn-primary" disabled>
                  {isAdmin ? 'Submit Organizer Evaluation (Preview Only)' : 'Submit Event Feedback (Preview Only)'}
                </button>
              </div>
            </div>
          ) : (
            <>
              <div className="question-list">
                {/* Fixed mandatory 5-star rating (cannot be edited or deleted) */}
                <div className="question-item question-item-fixed">
                  <div className="question-item-top">
                    <div className="question-main">
                      <div className="question-title-row">
                        <span className="order-pill">Fixed</span>
                        <strong>
                          {isAdmin
                            ? 'Overall Organizer Rating (1–5 Stars)'
                            : 'Overall Event Rating (1–5 Stars)'}
                        </strong>
                      </div>
                      <div className="row gap-sm mt-xs">
                        <span className={`badge ${isAdmin ? 'badge-role' : 'badge-success'}`}>
                          {isAdmin ? 'For Staff → Evaluate Organizer' : 'For Participants → Evaluate Event'}
                        </span>
                        <span className="badge badge-info">5-star rating</span>
                        <span className="badge badge-warning">Fixed · Required</span>
                        <StarRating value={5} readOnly size="sm" />
                      </div>
                      <small className="muted mt-xs" style={{ display: 'block' }}>
                        Always included on every {isAdmin ? 'Organizer Evaluation' : 'Event Feedback'} form (locked — cannot be removed).
                      </small>
                    </div>
                  </div>
                </div>

                {managedQuestions.length === 0 && (
                  <p className="muted">No additional custom questions yet. Click the + button to add one.</p>
                )}
                {managedQuestions.map((q, idx) => {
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
                            <span className={`badge ${isAdmin ? 'badge-role' : 'badge-success'}`}>
                              {isAdmin ? 'For Staff → Evaluate Organizer' : 'For Participants → Evaluate Event'}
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
                            disabled={busy || idx === managedQuestions.length - 1}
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
                          <label className="field full-width">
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
                  <h4 className="full-width">
                    {isAdmin ? 'Add Organizer Evaluation Question' : 'Add Event Feedback Question'}
                  </h4>
                  <label className="field full-width">
                    <span>Question Text *</span>
                    <input
                      type="text"
                      required
                      minLength={3}
                      maxLength={500}
                      placeholder={
                        isAdmin
                          ? 'e.g., How clearly did the organizer communicate duties to event staff?'
                          : 'e.g., How satisfied were you with the event venue?'
                      }
                      value={newText}
                      onChange={(e) => setNewText(e.target.value)}
                      autoFocus
                    />
                  </label>
                  <label className="field full-width">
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
                    title={isAdmin ? 'Add Organizer Evaluation Question' : 'Add Event Feedback Question'}
                    aria-label="Add New Question"
                  >
                    +
                  </button>
                </div>
              )}
            </>
          )}
        </div>
      )}
    </div>
  );
}
