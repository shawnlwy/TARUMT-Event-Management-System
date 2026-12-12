/**
 * Author: [Your Full Name]
 * Module: Module 5 - Event Feedback & Evaluation Module
 * Functions: 3. Feedback Submission, 4. Event Rating Management
 * Enhancements:
 *   - Fixed mandatory 5-star rating on both Event Feedback and Organizer Evaluation
 *   - Anonymous Feedback toggle (is_anonymous) preserving QR/duplicate checks
 *   - Edit Own Submitted Feedback (PUT /api/feedback/submissions/{id}) firing all 4 Observers
 *   - Live display of all 4 Observers (RatingStatistics, LowRatingAlert, EvaluationAudit, EmailAlert)
 */

import { useEffect, useState } from 'react';
import { feedbackApi } from '../services/feedbackApi';
import StarRating from './StarRating';

export default function FeedbackSubmissionPanel({
  mode = 'submit',
  selectedItem,
  currentUser,
  onRefresh,
  onHistoryCountChange,
}) {
  const event = selectedItem?.event;
  const form = selectedItem?.feedback_form;
  const eligibility = selectedItem?.eligibility;
  const hasSubmitted = selectedItem?.has_submitted;

  const role = (typeof currentUser?.role === 'string' ? currentUser.role : currentUser?.role?.name || '').toLowerCase();
  const isOrganizerEval = Boolean(eligibility?.is_event_staff || eligibility?.evaluation_type === 'organizer');
  const evaluationType = isOrganizerEval ? 'organizer' : 'event';

  const applicableQuestions = (form?.questions || []).filter(
    (q) => (q.target_type || 'event') === evaluationType
  );

  const [overallRating, setOverallRating] = useState(0);
  const [comments, setComments] = useState('');
  const [isAnonymous, setIsAnonymous] = useState(false);
  const [answers, setAnswers] = useState({});
  const [editingSubmission, setEditingSubmission] = useState(null);

  const [myHistory, setMyHistory] = useState([]);
  const [observerResult, setObserverResult] = useState(null);
  const [notice, setNotice] = useState(null);
  const [busy, setBusy] = useState(false);

  const loadMyHistory = async () => {
    try {
      const res = await feedbackApi.mySubmissions();
      const rows = res.data.data || [];
      setMyHistory(rows);
      onHistoryCountChange?.(rows.length);
    } catch {
      setMyHistory([]);
    }
  };

  useEffect(() => {
    setOverallRating(0);
    setComments('');
    setIsAnonymous(false);
    setAnswers({});
    setEditingSubmission(null);
    setNotice(null);
    setObserverResult(null);
    loadMyHistory();
  }, [form?.id, event?.id, currentUser?.id, mode]);

  const setAnswerValue = (questionId, field, value) => {
    setAnswers((prev) => ({
      ...prev,
      [questionId]: {
        ...(prev[questionId] || { question_id: questionId }),
        [field]: value,
      },
    }));
  };

  const startEditingSubmission = (sub) => {
    setEditingSubmission(sub);
    setOverallRating(sub.overall_rating || 0);
    setComments(sub.comments || '');
    setIsAnonymous(Boolean(sub.is_anonymous));
    const map = {};
    for (const a of sub.answers || []) {
      map[a.question_id] = {
        question_id: a.question_id,
        rating_value: a.rating_value,
        answer_text: a.answer_text || '',
      };
    }
    setAnswers(map);
    setNotice(null);
    setObserverResult(null);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const cancelEditing = () => {
    setEditingSubmission(null);
    setOverallRating(0);
    setComments('');
    setIsAnonymous(false);
    setAnswers({});
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    const targetEvalType = editingSubmission ? editingSubmission.evaluation_type || 'event' : evaluationType;
    const questionsForSubmit = editingSubmission
      ? (editingSubmission.form?.questions || []).filter((q) => (q.target_type || 'event') === targetEvalType)
      : applicableQuestions;

    if (!editingSubmission && !form) return;
    if (overallRating < 1 || overallRating > 5) {
      setNotice({
        type: 'error',
        text:
          targetEvalType === 'organizer'
            ? 'Please select a 1 to 5 star rating for the organizer before submitting.'
            : 'Please select a 1 to 5 star rating for the event before submitting.',
      });
      return;
    }

    setBusy(true);
    setNotice(null);
    setObserverResult(null);

    try {
      const formattedAnswers = questionsForSubmit
        .map((q) => {
          const entry = answers[q.id];
          if (!entry) return null;
          return {
            question_id: q.id,
            rating_value: q.question_type === 'rating' ? Number(entry.rating_value) || null : null,
            answer_text: q.question_type !== 'rating' ? entry.answer_text || null : null,
          };
        })
        .filter(Boolean);

      const payload = {
        overall_rating: overallRating,
        comments: comments || null,
        is_anonymous: isAnonymous,
        answers: formattedAnswers,
      };

      const res = editingSubmission
        ? await feedbackApi.updateSubmission(editingSubmission.id, payload)
        : await feedbackApi.submitFeedback(form.id, payload);

      setNotice({ type: 'success', text: res.data.message });
      setObserverResult(res.data.data?.observer_notifications || []);
      setEditingSubmission(null);
      await onRefresh();
      await loadMyHistory();
    } catch (err) {
      const errs = err.response?.data?.errors;
      const firstErr = errs ? Object.values(errs).flat()[0] : null;
      setNotice({ type: 'error', text: firstErr || err.response?.data?.message || 'Submission failed.' });
    } finally {
      setBusy(false);
    }
  };

  const isExpired = Boolean(
    form && (form.is_expired || (form.closes_at && new Date(form.closes_at).getTime() <= Date.now()))
  );
  const isEffectivelyOpen = Boolean(form && form.is_open && !isExpired);
  const canSubmit = Boolean(
    form && !hasSubmitted && eligibility?.eligible && (isOrganizerEval || isEffectivelyOpen)
  );

  // Match the current user's existing submission for the currently selected form (for quick Edit button)
  const existingForThisForm = form ? myHistory.find((h) => h.form_id === form.id) : null;

  const activeQuestions = editingSubmission
    ? (editingSubmission.form?.questions || []).filter(
        (q) => (q.target_type || 'event') === (editingSubmission.evaluation_type || 'event')
      )
    : applicableQuestions;

  const activeIsOrganizer = editingSubmission
    ? (editingSubmission.evaluation_type || 'event') === 'organizer'
    : isOrganizerEval;

  return (
    <div className="stack">
      {notice && <div className={`alert alert-${notice.type}`}>{notice.text}</div>}

      {observerResult && observerResult.length > 0 && (
        <div className="card observer-card">
          <h4>Observer Pattern Fired ({observerResult.length} Observers Notified)</h4>
          <p className="muted">
            <code>FeedbackSubmissionSubject</code> automatically notified all {observerResult.length} attached observers:
          </p>
          <div className="observer-grid">
            {observerResult.map((item) => (
              <div key={item.observer} className="observer-pill-card">
                <strong>{item.observer}</strong>
                <span className="badge badge-info">{item.result?.status || 'executed'}</span>
                {item.observer === 'RatingStatisticsObserver' && item.result?.summary && (
                  <small>
                    Event Avg: <strong>{item.result.summary.event_feedback?.average_rating ?? 0}/5</strong> · Organizer
                    Avg: <strong>{item.result.summary.organizer_evaluation?.average_rating ?? 0}/5</strong>
                  </small>
                )}
                {item.observer === 'LowRatingAlertObserver' && (
                  <small>
                    {item.result?.alert_raised
                      ? `${item.result.alert?.evaluation_label || 'Low-rating'} alert raised!`
                      : 'Rating above threshold (no alert needed).'}
                  </small>
                )}
                {item.observer === 'EvaluationAuditObserver' && (
                  <small>
                    Logged ({item.result?.entry?.action} · {item.result?.entry?.evaluation_type}) at{' '}
                    {new Date(item.result?.entry?.timestamp || Date.now()).toLocaleTimeString()}
                  </small>
                )}
                {item.observer === 'EmailAlertObserver' && (
                  <small>
                    {item.result?.email_sent
                      ? `Email alert sent to ${item.result.recipient_role} (${item.result.recipient})`
                      : item.result?.status === 'logged_fallback'
                      ? `Alert logged for ${item.result.recipient_role} (${item.result.recipient})`
                      : 'Rating > 2★ (no email alert needed).'}
                  </small>
                )}
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Main Submission OR Edit Own Feedback Card */}
      {(mode !== 'history' || editingSubmission) && (
        <div className="card">
        {editingSubmission ? (
          <>
            <div className="card-header">
              <div>
                <div className="row gap-sm mb-xs">
                  <span className="badge badge-warning">Editing Your Submission</span>
                  <span className={`badge ${activeIsOrganizer ? 'badge-role' : 'badge-success'}`}>
                    {activeIsOrganizer ? 'Member Staff → Organizer Evaluation' : 'Member Participant → Event Feedback'}
                  </span>
                </div>
                <h3>{editingSubmission.form?.event?.title || `Form #${editingSubmission.form_id}`}</h3>
                <p className="muted">Update your rating, answers, or anonymity preference and save.</p>
              </div>
              <button type="button" className="btn btn-secondary btn-sm" onClick={cancelEditing}>
                Cancel Edit
              </button>
            </div>
          </>
        ) : !event ? (
          <p className="muted">Select one of your involved events from the left sidebar.</p>
        ) : role === 'organizer' || role === 'admin' ? (
          <div className="alert alert-warning">
            <strong>Review Only:</strong>{' '}
            {eligibility?.reason || 'Organizers cannot submit feedback or evaluations.'}
          </div>
        ) : !form ? (
          <div className="alert alert-warning">
            No feedback form has been created for <strong>{event.title}</strong> by the organizer yet.
          </div>
        ) : (
          <div className="card-header">
            <div>
              <div className="row gap-sm mb-xs">
                <span className={`badge ${isOrganizerEval ? 'badge-role' : 'badge-success'}`}>
                  {isOrganizerEval ? 'Member Staff → Organizer Evaluation' : 'Member Participant → Event Feedback'}
                </span>
                {!isOrganizerEval && (
                  <span className={`badge ${isEffectivelyOpen ? 'badge-success' : isExpired ? 'badge-warning' : 'badge-muted'}`}>
                    {isEffectivelyOpen ? 'Form Open' : isExpired ? 'Closed (Deadline Passed)' : 'Closed'}
                  </span>
                )}
                {!isOrganizerEval && (
                  <span className={`badge ${eligibility?.attended ? 'badge-info' : 'badge-warning'}`}>
                    {eligibility?.attended ? 'QR Attendance Scanned ✓' : 'QR Not Scanned Yet'}
                  </span>
                )}
                {isOrganizerEval && (
                  <span className={`badge ${eligibility?.event_ended ? 'badge-info' : 'badge-warning'}`}>
                    {eligibility?.event_ended ? 'Event Ended ✓' : `Event ${event.status}`}
                  </span>
                )}
              </div>
              <h3>
                {isOrganizerEval
                  ? `Evaluate Organizer: ${event.organizer_name || 'Organizer'}`
                  : form.title}
              </h3>
              <p className="muted">
                {isOrganizerEval
                  ? `Event Staff evaluation of organizer performance for "${event.title}".`
                  : form.description || event.title}
              </p>
            </div>
          </div>
        )}

        {editingSubmission || (form && canSubmit) ? (
          <form onSubmit={handleSubmit} className="stack">
            <div className="rating-box">
              <div className="row-between">
                <label className="field-label">
                  {activeIsOrganizer
                    ? `Overall Organizer Rating (${editingSubmission?.form?.event?.organizer?.full_name || event?.organizer_name || 'Organizer'}) *`
                    : 'Overall Event Rating *'}
                </label>
                <span className="badge badge-warning">Fixed · Required (1–5 ★)</span>
              </div>
              <div className="row gap-md mt-xs">
                <StarRating value={overallRating} onChange={setOverallRating} size="lg" />
                <span className="rating-label">
                  {overallRating > 0 ? (
                    <>
                      <strong>{overallRating} / 5</strong>{' '}
                      {overallRating <= 2 ? '(Triggers LowRatingAlertObserver & EmailAlertObserver!)' : ''}
                    </>
                  ) : (
                    <span className="muted">Select 1 to 5 stars</span>
                  )}
                </span>
              </div>
            </div>

            {activeQuestions.map((q, idx) => (
              <div key={q.id} className="question-answer-box">
                <label className="field-label">
                  Q{idx + 1}. {q.question_text} {q.is_required && <span className="req">*</span>}
                </label>

                {q.question_type === 'rating' && (
                  <div className="row gap-sm mt-xs">
                    <StarRating
                      value={answers[q.id]?.rating_value || 0}
                      onChange={(val) => setAnswerValue(q.id, 'rating_value', val)}
                    />
                    <span className="muted">
                      {answers[q.id]?.rating_value ? `${answers[q.id].rating_value} / 5` : 'Select rating'}
                    </span>
                  </div>
                )}

                {q.question_type === 'multiple_choice' && (
                  <div className="radio-group mt-xs">
                    {(q.options_json || []).map((opt) => (
                      <label key={opt} className="radio-option">
                        <input
                          type="radio"
                          name={`q_${q.id}`}
                          value={opt}
                          checked={answers[q.id]?.answer_text === opt}
                          onChange={() => setAnswerValue(q.id, 'answer_text', opt)}
                        />
                        <span>{opt}</span>
                      </label>
                    ))}
                  </div>
                )}

                {q.question_type === 'text' && (
                  <textarea
                    rows={2}
                    className="mt-xs"
                    placeholder="Write your response..."
                    value={answers[q.id]?.answer_text || ''}
                    onChange={(e) => setAnswerValue(q.id, 'answer_text', e.target.value)}
                  />
                )}
              </div>
            ))}

            <label className="field">
              <span>
                {activeIsOrganizer
                  ? 'Additional Evaluation Remarks for Organizer (Optional)'
                  : 'Additional Comments / Suggestions for Event (Optional)'}
              </span>
              <textarea
                rows={3}
                placeholder={
                  activeIsOrganizer
                    ? 'Share feedback on organizer planning, communication, or execution...'
                    : 'Share anything we did well or should improve...'
                }
                value={comments}
                onChange={(e) => setComments(e.target.value)}
              />
            </label>

            {/* Feature #5: Anonymous Feedback Option */}
            <label className="m5-anon-box">
              <input
                type="checkbox"
                checked={isAnonymous}
                onChange={(e) => setIsAnonymous(e.target.checked)}
              />
              <div>
                <strong>Submit Anonymously</strong>
                <div className="muted">
                  Hides your name and university ID from the organizer (your account is still verified internally for
                  QR attendance and duplicate prevention).
                </div>
              </div>
            </label>

            <div className="row gap-sm">
              <button type="submit" className="btn btn-primary" disabled={busy}>
                {busy
                  ? 'Saving...'
                  : editingSubmission
                  ? 'Save Updated Feedback'
                  : activeIsOrganizer
                  ? 'Submit Organizer Evaluation'
                  : 'Submit Event Feedback'}
              </button>
              {editingSubmission && (
                <button type="button" className="btn btn-secondary" disabled={busy} onClick={cancelEditing}>
                  Cancel
                </button>
              )}
            </div>
          </form>
        ) : (
          form &&
          role !== 'organizer' &&
          role !== 'admin' && (
            hasSubmitted ? (
              <div className="alert alert-success row-between">
                <span>
                  You have already submitted your {isOrganizerEval ? 'organizer evaluation' : 'event feedback'} for this
                  event.
                </span>
                {existingForThisForm?.is_editable && (
                  <button
                    type="button"
                    className="btn btn-sm btn-primary"
                    onClick={() => startEditingSubmission(existingForThisForm)}
                  >
                    Edit My Feedback
                  </button>
                )}
              </div>
            ) : !isOrganizerEval && isExpired ? (
              <div className="alert alert-warning">
                <strong>Feedback Form Closed (Deadline Passed):</strong> The submission deadline (
                {new Date(form.closes_at).toLocaleString()}) has passed, so this form is no longer accepting responses.
              </div>
            ) : !isOrganizerEval && !form.is_open ? (
              <div className="alert alert-warning">This feedback form is closed and no longer accepting responses.</div>
            ) : (
              <div className="alert alert-warning">
                <strong>
                  {isOrganizerEval ? 'Event Has Not Ended Yet:' : 'QR Attendance Scan Required:'}
                </strong>{' '}
                {eligibility?.reason}
              </div>
            )
          )
        )}
        </div>
      )}

      {mode === 'history' && role !== 'organizer' && role !== 'admin' && (
        <div className="card">
          <h3>My Submitted Feedback &amp; Evaluations ({myHistory.length})</h3>
          {myHistory.length === 0 ? (
            <p className="muted">You haven&apos;t submitted any feedback or evaluations yet.</p>
          ) : (
            <div className="stack-sm mt-xs">
              {myHistory.map((sub) => (
                <div key={sub.id} className="history-item">
                  <div className="row-between">
                    <div className="row gap-sm">
                      <strong>{sub.form?.event?.title || `Form #${sub.form_id}`}</strong>
                      <span className={`badge ${sub.evaluation_type === 'organizer' ? 'badge-role' : 'badge-success'}`}>
                        {sub.evaluation_type === 'organizer' ? 'Organizer Evaluation' : 'Event Feedback'}
                      </span>
                      {sub.is_anonymous && <span className="badge badge-muted">Anonymous</span>}
                      {sub.updated_at && <span className="badge badge-info">Edited</span>}
                    </div>
                    <div className="row gap-sm">
                      <StarRating value={sub.overall_rating} readOnly size="sm" />
                      {sub.is_editable && (
                        <button
                          type="button"
                          className="btn btn-sm btn-secondary"
                          onClick={() => startEditingSubmission(sub)}
                        >
                          Edit
                        </button>
                      )}
                    </div>
                  </div>
                  {sub.comments && <p className="mt-xs">{sub.comments}</p>}
                  <small className="muted">
                    Submitted: {new Date(sub.submitted_at).toLocaleString()}
                    {sub.updated_at && ` · Updated: ${new Date(sub.updated_at).toLocaleString()}`}
                  </small>
                </div>
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
