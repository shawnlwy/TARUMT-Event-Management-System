/**
 * Author: [Your Full Name]
 * Module: Module 5 - Event Feedback & Evaluation Module
 * Functions: 3. Feedback Submission, 4. Event Rating Management
 * Rules:
 *   - Member Participant: can submit Event Feedback ('event') ONLY after QR attendance is scanned.
 *   - Member Staff (approved event_staff): can submit Organizer Evaluation ('organizer') ONLY after event ends.
 *   - Organizer / Admin: cannot submit feedback/evaluation.
 */

import { useEffect, useState } from 'react';
import { feedbackApi } from '../services/feedbackApi';
import StarRating from './StarRating';

export default function FeedbackSubmissionPanel({ selectedItem, currentUser, onRefresh }) {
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
  const [answers, setAnswers] = useState({});
  const [myHistory, setMyHistory] = useState([]);
  const [observerResult, setObserverResult] = useState(null);
  const [notice, setNotice] = useState(null);
  const [busy, setBusy] = useState(false);

  const loadMyHistory = async () => {
    try {
      const res = await feedbackApi.mySubmissions();
      setMyHistory(res.data.data || []);
    } catch {
      setMyHistory([]);
    }
  };

  useEffect(() => {
    setOverallRating(0);
    setComments('');
    setAnswers({});
    setNotice(null);
    setObserverResult(null);
    loadMyHistory();
  }, [form?.id, event?.id, currentUser?.id]);

  const setAnswerValue = (questionId, field, value) => {
    setAnswers((prev) => ({
      ...prev,
      [questionId]: {
        ...(prev[questionId] || { question_id: questionId }),
        [field]: value,
      },
    }));
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!form) return;
    if (overallRating < 1 || overallRating > 5) {
      setNotice({
        type: 'error',
        text: isOrganizerEval
          ? 'Please select a 1 to 5 star rating for the organizer before submitting.'
          : 'Please select a 1 to 5 star rating for the event before submitting.',
      });
      return;
    }
    setBusy(true);
    setNotice(null);
    setObserverResult(null);

    try {
      const formattedAnswers = applicableQuestions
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

      const res = await feedbackApi.submitFeedback(form.id, {
        overall_rating: overallRating,
        comments: comments || null,
        answers: formattedAnswers,
      });

      setNotice({ type: 'success', text: res.data.message });
      setObserverResult(res.data.data?.observer_notifications || []);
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
  // Staff Organizer Evaluation is governed by event completion + approved staff (not organizer's event-form close toggle/deadline)
  const canSubmit = Boolean(
    form && !hasSubmitted && eligibility?.eligible && (isOrganizerEval || isEffectivelyOpen)
  );

  return (
    <div className="stack">
      {notice && <div className={`alert alert-${notice.type}`}>{notice.text}</div>}

      {observerResult && observerResult.length > 0 && (
        <div className="card observer-card">
          <h4>Observer Pattern Fired ({observerResult.length} Observers Notified)</h4>
          <p className="muted">
            <code>FeedbackSubmissionSubject</code> automatically notified all attached observers:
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
                      ? `${item.result.alert?.evaluation_label || 'Low-rating'} alert raised for organizer!`
                      : 'Rating above threshold (no alert needed).'}
                  </small>
                )}
                {item.observer === 'EvaluationAuditObserver' && (
                  <small>
                    Logged ({item.result?.entry?.evaluation_type}) at{' '}
                    {new Date(item.result?.entry?.timestamp || Date.now()).toLocaleTimeString()}
                  </small>
                )}
              </div>
            ))}
          </div>
        </div>
      )}

      <div className="card">
        {!event ? (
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
          <>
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

            {hasSubmitted ? (
              <div className="alert alert-success">
                You have already submitted your {isOrganizerEval ? 'organizer evaluation' : 'event feedback'} for this
                event. (Duplicate submissions are blocked.)
              </div>
            ) : !isOrganizerEval && isExpired ? (
              <div className="alert alert-warning">
                <strong>Feedback Form Closed (Deadline Passed):</strong> The submission deadline (
                {new Date(form.closes_at).toLocaleString()}) has passed, so this form is no longer accepting responses.
              </div>
            ) : !isOrganizerEval && !form.is_open ? (
              <div className="alert alert-warning">This feedback form is closed and no longer accepting responses.</div>
            ) : !canSubmit ? (
              <div className="alert alert-warning">
                <strong>
                  {isOrganizerEval ? 'Event Has Not Ended Yet:' : 'QR Attendance Scan Required:'}
                </strong>{' '}
                {eligibility?.reason}
              </div>
            ) : (
              <form onSubmit={handleSubmit} className="stack">
                <div className="rating-box">
                  <div className="row-between">
                    <label className="field-label">
                      {isOrganizerEval
                        ? `Overall Organizer Rating (${event.organizer_name}) *`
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
                          {overallRating <= 2 ? '(Triggers LowRatingAlertObserver!)' : ''}
                        </>
                      ) : (
                        <span className="muted">Select 1 to 5 stars</span>
                      )}
                    </span>
                  </div>
                </div>

                {applicableQuestions.map((q, idx) => (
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
                    {isOrganizerEval
                      ? 'Additional Evaluation Remarks for Organizer (Optional)'
                      : 'Additional Comments / Suggestions for Event (Optional)'}
                  </span>
                  <textarea
                    rows={3}
                    placeholder={
                      isOrganizerEval
                        ? 'Share feedback on organizer planning, communication, or execution...'
                        : 'Share anything we did well or should improve...'
                    }
                    value={comments}
                    onChange={(e) => setComments(e.target.value)}
                  />
                </label>

                <div>
                  <button type="submit" className="btn btn-primary" disabled={busy}>
                    {busy
                      ? 'Submitting...'
                      : isOrganizerEval
                      ? 'Submit Organizer Evaluation'
                      : 'Submit Event Feedback'}
                  </button>
                </div>
              </form>
            )}
          </>
        )}
      </div>

      {role !== 'organizer' && role !== 'admin' && (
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
                    </div>
                    <StarRating value={sub.overall_rating} readOnly size="sm" />
                  </div>
                  {sub.comments && <p className="mt-xs">{sub.comments}</p>}
                  <small className="muted">Submitted: {new Date(sub.submitted_at).toLocaleString()}</small>
                </div>
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
