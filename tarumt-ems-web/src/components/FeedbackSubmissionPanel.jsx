/**
 * Author: [Your Full Name]
 * Module: Module 5 - Event Feedback & Evaluation Module
 * Functions: 3. Feedback Submission, 4. Event Rating Management
 * Rules:
 *   - Only open after event status is 'completed'.
 *   - Student (Participant) evaluates the Event ('event').
 *   - Staff evaluates the Organizer ('organizer').
 *   - Organizer cannot submit feedback/evaluation; can only manage & review.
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
  const evaluationType =
    eligibility?.evaluation_type || (eligibility?.is_event_staff || role === 'staff' ? 'organizer' : role === 'member' || role === 'student' ? 'event' : null);
  const isOrganizerEval = evaluationType === 'organizer';

  const applicableQuestions = (form?.questions || []).filter(
    (q) => (q.target_type || 'event') === (evaluationType || 'event')
  );

  const [overallRating, setOverallRating] = useState(5);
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
    setOverallRating(5);
    setComments('');
    setAnswers({});
    setNotice(null);
    setObserverResult(null);
    loadMyHistory();
  }, [form?.id, currentUser?.id]);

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

  const canSubmit = form && form.is_open && !hasSubmitted && Boolean(eligibility?.eligible);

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
          <p className="muted">Select an event from the left sidebar.</p>
        ) : role === 'organizer' || role === 'admin' ? (
          <div className="alert alert-warning">
            <strong>{role === 'organizer' ? 'Organizers Cannot Submit Feedback or Evaluations:' : 'Admin Account:'}</strong>{' '}
            {eligibility?.reason ||
              'Organizers cannot submit feedback or evaluations. Please switch to "Manage Form & Questions" or "Analytics, Observer & Report" to review your event evaluations.'}
          </div>
        ) : event.status !== 'completed' ? (
          <div className="alert alert-warning">
            <strong>Event Not Completed Yet ({event.status}):</strong> Feedback and evaluation can only be submitted
            after <strong>{event.title}</strong> has ended.
          </div>
        ) : !form ? (
          <p className="muted">
            No feedback form has been published for <strong>{event.title}</strong> yet.
          </p>
        ) : (
          <>
            <div className="card-header">
              <div>
                <div className="row gap-sm mb-xs">
                  <span className={`badge ${isOrganizerEval ? 'badge-role' : 'badge-success'}`}>
                    {isOrganizerEval ? 'Staff → Organizer Evaluation' : 'Participant → Event Feedback'}
                  </span>
                  <span className={`badge ${form.is_open ? 'badge-success' : 'badge-muted'}`}>
                    {form.is_open ? 'Open' : 'Closed'}
                  </span>
                  {eligibility?.attended && <span className="badge badge-info">QR Attendance Verified</span>}
                </div>
                <h3>
                  {isOrganizerEval
                    ? `Evaluate Event Organizer: ${event.organizer_name || 'Organizer'}`
                    : form.title}
                </h3>
                <p className="muted">
                  {isOrganizerEval
                    ? `Staff evaluation of organizer performance for "${event.title}".`
                    : form.description || event.title}
                </p>
              </div>
            </div>

            {hasSubmitted ? (
              <div className="alert alert-success">
                You have already submitted your {isOrganizerEval ? 'organizer evaluation' : 'event feedback'} for this
                event. (Duplicate submissions are blocked.)
              </div>
            ) : !form.is_open ? (
              <div className="alert alert-warning">This feedback form is closed and no longer accepting responses.</div>
            ) : !canSubmit ? (
              <div className="alert alert-warning">
                {eligibility?.reason || 'You are not eligible to submit feedback for this event.'}
              </div>
            ) : (
              <form onSubmit={handleSubmit} className="stack">
                <div className="rating-box">
                  <label className="field-label">
                    {isOrganizerEval
                      ? `Overall Rating for Organizer (${event.organizer_name}) *`
                      : 'Overall Event Rating *'}
                  </label>
                  <div className="row gap-md">
                    <StarRating value={overallRating} onChange={setOverallRating} size="lg" />
                    <span className="rating-label">
                      <strong>{overallRating} / 5</strong>{' '}
                      {overallRating <= 2 ? '(Triggers LowRatingAlertObserver!)' : ''}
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
            <div className="stack-sm">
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
