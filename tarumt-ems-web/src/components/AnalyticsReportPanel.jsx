/**
 * Author: [Your Full Name]
 * Module: Module 5 - Event Feedback & Evaluation Module
 * Functions: 5. Response Management, 6. Feedback Analysis, 7. Statistics & Visualization, 8. Evaluation Report
 * Enhancements:
 *   - Sentiment Breakdown (Positive / Neutral / Negative) & Top Keywords Cloud
 *   - Official Printable TAR UMT Evaluation Summary Header & Post-Event Reflection Notes / Action Plan
 *   - Anonymous response privacy badges (identity masked server-side for Organizers)
 *   - 4-Observer live telemetry panel
 */

import { useEffect, useState } from 'react';
import { feedbackApi } from '../services/feedbackApi';
import StarRating from './StarRating';

export default function AnalyticsReportPanel({ selectedItem, currentUser, onRefresh }) {
  const event = selectedItem?.event;
  const form = selectedItem?.feedback_form;
  const canManage = selectedItem?.can_manage;
  const roleName = (typeof currentUser?.role === 'string' ? currentUser.role : currentUser?.role?.name || '').toLowerCase();
  const isAdmin = roleName === 'admin';

  const [analytics, setAnalytics] = useState(null);
  const [responses, setResponses] = useState([]);
  const [evalTypeFilter, setEvalTypeFilter] = useState('');
  const [ratingFilter, setRatingFilter] = useState('');
  const [searchTerm, setSearchTerm] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(null);

  // Feature #8: Organizer / Admin Reflection Notes & Action Plan
  const [reflectionNotes, setReflectionNotes] = useState('');
  const [savingNotes, setSavingNotes] = useState(false);
  const [notesNotice, setNotesNotice] = useState(null);

  // Observer telemetry show-more toggles (default: show 5)
  const [showAllAlerts, setShowAllAlerts] = useState(false);
  const [showAllAudit, setShowAllAudit] = useState(false);

  // Send Feedback Reminder to Pending Attendees (consumes Module 4 /attendees REST API)
  const [sendingReminders, setSendingReminders] = useState(false);
  const [reminderNotice, setReminderNotice] = useState(null);

  const loadData = async () => {
    if (!form || !canManage) return;
    setLoading(true);
    setError(null);
    try {
      const [analyticsRes, responsesRes] = await Promise.all([
        feedbackApi.getAnalytics(form.id),
        feedbackApi.listResponses(form.id, {
          ...(isAdmin && evalTypeFilter ? { evaluation_type: evalTypeFilter } : {}),
          ...(ratingFilter ? { rating: ratingFilter } : {}),
          ...(searchTerm ? { search: searchTerm } : {}),
        }),
      ]);
      const anaData = analyticsRes.data.data;
      setAnalytics(anaData);
      setReflectionNotes(anaData?.form?.reflection_notes || '');
      setResponses(responsesRes.data.data || []);
    } catch (err) {
      setError(err.response?.data?.message || 'Failed to load analytics.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    setAnalytics(null);
    setResponses([]);
    setNotesNotice(null);
    setReminderNotice(null);
    setShowAllAlerts(false);
    setShowAllAudit(false);
    loadData();
  }, [form?.id, canManage, ratingFilter, evalTypeFilter, isAdmin]);

  const handleSearch = (e) => {
    e.preventDefault();
    loadData();
  };

  const handleSaveReflection = async (e) => {
    e.preventDefault();
    if (!form) return;
    setSavingNotes(true);
    setNotesNotice(null);
    try {
      const res = await feedbackApi.updateReflectionNotes(form.id, reflectionNotes);
      setNotesNotice({ type: 'success', text: res.data.message });
      setAnalytics((prev) =>
        prev ? { ...prev, form: { ...prev.form, reflection_notes: res.data.data.reflection_notes } } : prev
      );
    } catch (err) {
      setNotesNotice({ type: 'error', text: err.response?.data?.message || 'Failed to save reflection notes.' });
    } finally {
      setSavingNotes(false);
    }
  };

  const handleExportCsv = async () => {
    if (!form) return;
    try {
      const res = await feedbackApi.downloadCsvReport(form.id);
      const blob = new Blob([res.data], { type: 'text/csv;charset=utf-8;' });
      const url = window.URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      link.setAttribute('download', `tarumt_ems_evaluation_report_event_${event.id}.csv`);
      document.body.appendChild(link);
      link.click();
      link.remove();
      window.URL.revokeObjectURL(url);
    } catch {
      setError('Failed to export CSV report.');
    }
  };

  const handleDeleteResponse = async (submissionId) => {
    if (!window.confirm('Delete this feedback response? All 4 Observers will automatically recalculate statistics.')) return;
    try {
      await feedbackApi.deleteSubmission(submissionId);
      await onRefresh();
      await loadData();
    } catch (err) {
      setError(err.response?.data?.message || 'Failed to delete response.');
    }
  };

  const handleSendReminders = async () => {
    if (!form || !analytics) return;
    const pendingCount = analytics.summary?.pending_feedback_count ?? 0;
    if (
      pendingCount > 0 &&
      !window.confirm(
        `Send a feedback reminder email (with the direct form link) to ${pendingCount} QR-checked-in attendee(s) who have not submitted feedback yet?`
      )
    ) {
      return;
    }

    setSendingReminders(true);
    setReminderNotice(null);
    try {
      const res = await feedbackApi.sendPendingReminders(form.id);
      const data = res.data.data || {};
      const names = Array.isArray(data.reminded_names) && data.reminded_names.length > 0
        ? ` Recipients: ${data.reminded_names.join(', ')}.`
        : '';
      setReminderNotice({
        type: 'success',
        text: `${res.data.message}${names}`,
      });
      await loadData();
    } catch (err) {
      setReminderNotice({
        type: 'error',
        text: err.response?.data?.message || 'Failed to send feedback reminders.',
      });
    } finally {
      setSendingReminders(false);
    }
  };

  if (!event) {
    return <div className="card">Select an event from the left panel to view analytics and reports.</div>;
  }

  if (!canManage) {
    return (
      <div className="card alert-warning">
        <strong>Organizer / Admin Access Only (RBAC):</strong> Only the event organizer or an administrator can view
        analytics, observer telemetry, and evaluation reports.
      </div>
    );
  }

  if (!form) {
    return (
      <div className="card">
        <h3>No Feedback Form Created Yet</h3>
        <p className="muted mt-xs">
          <strong>{event.title}</strong> does not have a feedback form yet. Switch to the{' '}
          <strong>Manage Form &amp; Questions</strong> tab above to create one.
        </p>
      </div>
    );
  }

  const canViewOrganizerEval = Boolean(analytics?.can_view_organizer_evaluation && analytics?.organizer_evaluation);
  const eventQuestions = (analytics?.question_breakdown || []).filter((q) => (q.target_type || 'event') === 'event');
  const organizerQuestions = canViewOrganizerEval
    ? (analytics?.question_breakdown || []).filter((q) => q.target_type === 'organizer')
    : [];

  const renderQuestionList = (list) => (
    <div className="stack">
      {list.length === 0 ? (
        <p className="muted">No questions configured for this section yet.</p>
      ) : (
        list.map((q, idx) => (
          <div key={q.question_id} className="question-stat-box">
            <div className="row-between">
              <strong>
                Q{idx + 1}. {q.question_text}
              </strong>
              <span className="badge badge-info">{q.question_type}</span>
            </div>

            {q.question_type === 'rating' && (
              <div className="mt-sm">
                <div className="row gap-sm">
                  <span>
                    Average: <strong>{q.average_rating} / 5</strong>
                  </span>
                  <StarRating value={q.average_rating} readOnly size="sm" />
                  <span className="muted">({q.answer_count} answers)</span>
                </div>
              </div>
            )}

            {q.question_type === 'multiple_choice' && (
              <div className="chart-bars mt-sm">
                {(q.option_counts || []).map((opt) => (
                  <div key={opt.option} className="bar-row">
                    <span className="bar-label-wide">{opt.option}</span>
                    <div className="bar-track">
                      <div className="bar-fill" style={{ width: `${opt.percentage}%` }} />
                    </div>
                    <span className="bar-meta">
                      {opt.count} ({opt.percentage}%)
                    </span>
                  </div>
                ))}
              </div>
            )}

            {q.question_type === 'text' && (
              <ul className="text-answers-list mt-sm">
                {(q.sample_answers || []).length === 0 ? (
                  <li className="muted">No text responses yet.</li>
                ) : (
                  q.sample_answers.map((ans, i) => <li key={i}>&ldquo;{ans}&rdquo;</li>)
                )}
              </ul>
            )}
          </div>
        ))
      )}
    </div>
  );

  return (
    <div className="stack">
      {error && <div className="alert alert-error">{error}</div>}

      {/* Official Print-Only Report Header */}
      {analytics && (
        <div className="m5-print-banner print-only">
          <h2>TAR UMT Event Management System — Official Evaluation Summary</h2>
          <p>
            <strong>Event:</strong> {event.title} ({event.category || 'Event'} · {event.status}) |{' '}
            <strong>Organizer:</strong> {event.organizer_name} | <strong>Generated:</strong>{' '}
            {new Date(analytics.generated_at).toLocaleString()}
          </p>
        </div>
      )}

      <div className="card no-print">
        <div className="card-header">
          <div>
            <h3>
              {canViewOrganizerEval
                ? 'Admin Review: Event Feedback & Organizer Evaluation Report'
                : 'Organizer Review: Event Feedback Analytics & Report'}
            </h3>
            <p className="muted">
              {event.title} ({event.status}) · Organizer: {event.organizer_name}
              {!canViewOrganizerEval &&
                ' · Showing Participant Event Feedback only (Staff Organizer Evaluations are Admin-only)'}
            </p>
          </div>
          <div className="row gap-sm">
            <button type="button" className="btn btn-secondary" onClick={loadData} disabled={loading}>
              Refresh
            </button>
            <button type="button" className="btn btn-secondary" onClick={() => window.print()}>
              Print Official Report
            </button>
            <button type="button" className="btn btn-primary" onClick={handleExportCsv}>
              Export CSV Report
            </button>
          </div>
        </div>
      </div>

      {loading && !analytics ? (
        <div className="card">Loading evaluation analytics...</div>
      ) : (
        analytics && (
          <>
            {reminderNotice && (
              <div className={`alert alert-${reminderNotice.type} no-print`}>{reminderNotice.text}</div>
            )}

            {/* KPI Summary Cards */}
            <div className="kpi-grid">
              <div className="kpi-card">
                <span className="kpi-label">Event Rating (Participants)</span>
                <div className="kpi-value">{analytics.event_feedback.average_rating} / 5</div>
                <StarRating value={analytics.event_feedback.average_rating} readOnly size="sm" />
                <small className="muted">
                  {analytics.event_feedback.total_responses} participant responses ·{' '}
                  <strong>{analytics.event_feedback.satisfaction_band}</strong>
                </small>
              </div>

              {canViewOrganizerEval && (
                <div className="kpi-card">
                  <span className="kpi-label">Organizer Rating (Staff)</span>
                  <div className="kpi-value">{analytics.organizer_evaluation.average_rating} / 5</div>
                  <StarRating value={analytics.organizer_evaluation.average_rating} readOnly size="sm" />
                  <small className="muted">
                    {analytics.organizer_evaluation.total_responses} staff evaluations ·{' '}
                    <strong>{analytics.organizer_evaluation.satisfaction_band}</strong>
                  </small>
                </div>
              )}

              <div className="kpi-card">
                <div className="row-between">
                  <span className="kpi-label">Participant Response Rate</span>
                  {analytics.integration?.module4_summary_source === 'module4_rest_api' && (
                    <span className="badge badge-info" title="Live turnout fetched from Module 4 REST Web Service">
                      Module 4 API ✓
                    </span>
                  )}
                </div>
                <div className="kpi-value">{analytics.summary.response_rate_percent}%</div>
                <small className="muted">
                  {analytics.event_feedback.total_responses} of {analytics.summary.attended_participants} attended (
                  {analytics.summary.registered_participants} registered
                  {typeof analytics.summary.pending_feedback_count === 'number'
                    ? ` · ${analytics.summary.pending_feedback_count} pending`
                    : ''}
                  )
                </small>

                {(() => {
                  const pendingCount = analytics.summary?.pending_feedback_count ?? 0;
                  const formExpired = Boolean(
                    analytics.form?.closes_at && new Date(analytics.form.closes_at).getTime() <= Date.now()
                  );
                  const formOpen = Boolean(analytics.form?.is_open) && !formExpired;
                  const lastReminder = analytics.integration?.last_reminder;

                  return (
                    <div className="mt-xs no-print">
                      {pendingCount > 0 && formOpen && (
                        <button
                          type="button"
                          className="btn btn-primary btn-sm"
                          disabled={sendingReminders}
                          onClick={handleSendReminders}
                        >
                          {sendingReminders
                            ? 'Sending Reminders...'
                            : `✉ Remind Pending Attendees (${pendingCount})`}
                        </button>
                      )}
                      {pendingCount > 0 && !formOpen && (
                        <small className="muted">Reopen form to remind {pendingCount} pending attendee(s).</small>
                      )}
                      {pendingCount === 0 && analytics.summary.attended_participants > 0 && (
                        <small style={{ color: '#67d4c2' }}>✓ All checked-in attendees have responded</small>
                      )}
                      {lastReminder?.sent_at && (
                        <small className="muted" style={{ display: 'block', marginTop: '0.25rem' }}>
                          Last reminder: {new Date(lastReminder.sent_at).toLocaleString()} ({lastReminder.pending_count}{' '}
                          sent)
                        </small>
                      )}
                    </div>
                  );
                })()}
              </div>

              <div className="kpi-card">
                <span className="kpi-label">Low-Rating Alerts (≤ 2★)</span>
                <div className="kpi-value">{analytics.summary.low_rating_count}</div>
                <small className="muted">Monitored by LowRatingAlert &amp; EmailAlert Observers</small>
              </div>
            </div>

            {/* Star Distribution Charts */}
            <div className={canViewOrganizerEval ? 'two-col' : ''}>
              <div className="card">
                <h3>Participant Event Rating Distribution</h3>
                <div className="chart-bars mt-sm">
                  {analytics.event_feedback.rating_distribution.map((row) => (
                    <div key={row.rating} className="bar-row">
                      <span className="bar-label">{row.rating} ★</span>
                      <div className="bar-track">
                        <div
                          className={`bar-fill ${row.rating <= 2 ? 'bar-warn' : ''}`}
                          style={{ width: `${row.percentage}%` }}
                        />
                      </div>
                      <span className="bar-meta">
                        {row.count} ({row.percentage}%)
                      </span>
                    </div>
                  ))}
                </div>
              </div>

              {canViewOrganizerEval && (
                <div className="card">
                  <h3>Staff Organizer Rating Distribution (Admin Only)</h3>
                  <div className="chart-bars mt-sm">
                    {analytics.organizer_evaluation.rating_distribution.map((row) => (
                      <div key={row.rating} className="bar-row">
                        <span className="bar-label">{row.rating} ★</span>
                        <div className="bar-track">
                          <div
                            className={`bar-fill ${row.rating <= 2 ? 'bar-warn' : ''}`}
                            style={{ width: `${row.percentage}%` }}
                          />
                        </div>
                        <span className="bar-meta">
                          {row.count} ({row.percentage}%)
                        </span>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>

            {/* Per-Question Analytics */}
            <div className="card">
              <h3>Participant Event Feedback Questions ({eventQuestions.length})</h3>
              <p className="muted mb-xs">Evaluates event content, speakers, and participant experience.</p>
              {renderQuestionList(eventQuestions)}
            </div>

            {canViewOrganizerEval && (
              <div className="card">
                <h3>Staff Organizer Evaluation Questions ({organizerQuestions.length})</h3>
                <p className="muted mb-xs">
                  Admin-only view: evaluates organizer planning, coordination, and procedure compliance.
                </p>
                {renderQuestionList(organizerQuestions)}
              </div>
            )}

            {/* Feature #8: Official Evaluation Summary / Organizer Reflection Notes & Action Plan */}
            <div className="card">
              <div className="card-header">
                <div>
                  <h3>Post-Event Reflection Notes &amp; Action Plan</h3>
                  <p className="muted">
                    Document key takeaways and concrete improvements for future TAR UMT events (included in Official
                    Printed Report &amp; CSV Export).
                  </p>
                </div>
              </div>

              {notesNotice && <div className={`alert alert-${notesNotice.type} mb-xs`}>{notesNotice.text}</div>}

              {/* Print view renders clean paragraph */}
              <div className="print-only">
                <p>{reflectionNotes || 'No post-event reflection notes recorded.'}</p>
              </div>

              <form onSubmit={handleSaveReflection} className="stack-sm no-print">
                <textarea
                  rows={3}
                  maxLength={3000}
                  placeholder="e.g., Test hall Wi-Fi and AV microphones 30 minutes prior; extend hands-on lab Q&A by 20 minutes next semester..."
                  value={reflectionNotes}
                  onChange={(e) => setReflectionNotes(e.target.value)}
                />
                <div>
                  <button type="submit" className="btn btn-primary btn-sm" disabled={savingNotes}>
                    {savingNotes ? 'Saving Notes...' : 'Save Reflection Notes'}
                  </button>
                </div>
              </form>
            </div>

            {/* Observer Pattern Activity Panel */}
            <div className="card observer-card">
              <h3>Observer Pattern Live Telemetry (4 Observers Active)</h3>
              <p className="muted">
                Real-time state updated by <code>RatingStatisticsObserver</code>, <code>LowRatingAlertObserver</code>,{' '}
                <code>EvaluationAuditObserver</code>, and <code>EmailAlertObserver</code>.
              </p>

              <div className="two-col mt-sm">
                <div>
                  <h4>Low-Rating Alerts ({analytics.observer_activity.low_rating_alerts.length})</h4>
                  {analytics.observer_activity.low_rating_alerts.length === 0 ? (
                    <p className="muted">No low-rating alerts recorded.</p>
                  ) : (
                    <>
                      <div className="stack-xs">
                        {(showAllAlerts
                          ? analytics.observer_activity.low_rating_alerts
                          : analytics.observer_activity.low_rating_alerts.slice(0, 5)
                        ).map((alert) => (
                          <div key={alert.id} className="alert-item">
                            <strong>{alert.overall_rating} ★ Low Rating</strong>{' '}
                            <span className="badge badge-warning">
                              {alert.evaluation_label || 'Participant Event Feedback'}
                            </span>
                            {alert.comments_preview && <p className="muted">&ldquo;{alert.comments_preview}&rdquo;</p>}
                          </div>
                        ))}
                      </div>
                      {analytics.observer_activity.low_rating_alerts.length > 5 && (
                        <div className="mt-sm no-print">
                          <button
                            type="button"
                            className="btn btn-sm btn-secondary"
                            onClick={() => setShowAllAlerts((v) => !v)}
                          >
                            {showAllAlerts
                              ? 'Show Less'
                              : `Show More (${analytics.observer_activity.low_rating_alerts.length - 5} more)`}
                          </button>
                        </div>
                      )}
                    </>
                  )}
                </div>

                <div>
                  <h4>Evaluation Audit Log ({analytics.observer_activity.audit_log.length})</h4>
                  {analytics.observer_activity.audit_log.length === 0 ? (
                    <p className="muted">No observer audit events cached yet.</p>
                  ) : (
                    <>
                      <div className="stack-xs">
                        {(showAllAudit
                          ? analytics.observer_activity.audit_log
                          : analytics.observer_activity.audit_log.slice(0, 5)
                        ).map((entry, idx) => (
                          <div key={idx} className="audit-item">
                            <span className="badge badge-muted">{entry.action}</span>{' '}
                            <span
                              className={`badge ${
                                entry.evaluation_type === 'organizer' ? 'badge-role' : 'badge-success'
                              }`}
                            >
                              {entry.evaluation_type || 'event'}
                            </span>{' '}
                            {entry.is_anonymous && <span className="badge badge-muted">Anon</span>}{' '}
                            <strong>{entry.user_name}</strong> ({entry.overall_rating} ★)
                          </div>
                        ))}
                      </div>
                      {analytics.observer_activity.audit_log.length > 5 && (
                        <div className="mt-sm no-print">
                          <button
                            type="button"
                            className="btn btn-sm btn-secondary"
                            onClick={() => setShowAllAudit((v) => !v)}
                          >
                            {showAllAudit
                              ? 'Show Less'
                              : `Show More (${analytics.observer_activity.audit_log.length - 5} more)`}
                          </button>
                        </div>
                      )}
                    </>
                  )}
                </div>
              </div>
            </div>

            {/* Response Management Table (Interactive on screen; excluded from Printed Official Report) */}
            <div className="card no-print">
              <div className="m5-response-header">
                <h3>
                  {canViewOrganizerEval
                    ? `All Feedback & Organizer Evaluations (${responses.length})`
                    : `Participant Event Feedback Responses (${responses.length})`}
                </h3>
                <form onSubmit={handleSearch} className="m5-filter-bar no-print">
                  {canViewOrganizerEval && (
                    <select value={evalTypeFilter} onChange={(e) => setEvalTypeFilter(e.target.value)}>
                      <option value="">All Evaluation Types</option>
                      <option value="event">Event Feedback (Participants)</option>
                      <option value="organizer">Organizer Evaluation (Staff)</option>
                    </select>
                  )}
                  <select value={ratingFilter} onChange={(e) => setRatingFilter(e.target.value)}>
                    <option value="">All Ratings</option>
                    <option value="5">5 Stars</option>
                    <option value="4">4 Stars</option>
                    <option value="3">3 Stars</option>
                    <option value="2">2 Stars</option>
                    <option value="1">1 Star</option>
                  </select>
                  <input
                    type="text"
                    className="m5-filter-search"
                    placeholder="Search name, ID, comment..."
                    value={searchTerm}
                    onChange={(e) => setSearchTerm(e.target.value)}
                  />
                  <button type="submit" className="btn btn-secondary">
                    Filter
                  </button>
                </form>
              </div>

              {responses.length === 0 ? (
                <p className="muted">No feedback responses match your filter.</p>
              ) : (
                <div className="table-wrap">
                  <table className="data-table">
                    <thead>
                      <tr>
                        <th>Type</th>
                        <th>Member</th>
                        <th>Rating</th>
                        <th>Comments &amp; Answers</th>
                        <th>Submitted</th>
                        {isAdmin && <th className="no-print">Admin Action</th>}
                      </tr>
                    </thead>
                    <tbody>
                      {responses.map((sub) => (
                        <tr key={sub.id}>
                          <td>
                            <div className="stack-xs">
                              <span
                                className={`badge ${
                                  sub.evaluation_type === 'organizer' ? 'badge-role' : 'badge-success'
                                }`}
                              >
                                {sub.evaluation_type === 'organizer' ? 'Staff → Organizer' : 'Participant → Event'}
                              </span>
                              {sub.is_anonymous && <span className="badge badge-muted">Anonymous</span>}
                              {sub.updated_at && <span className="badge badge-info">Edited</span>}
                            </div>
                          </td>
                          <td>
                            <strong>{sub.user?.full_name}</strong>
                            <div className="muted">
                              {sub.user?.university_id}
                              {sub.user?.faculty && sub.user?.faculty !== '—' ? ` · ${sub.user.faculty}` : ''}
                            </div>
                          </td>
                          <td>
                            <StarRating value={sub.overall_rating} readOnly size="sm" />
                          </td>
                          <td>
                            {sub.comments && <div className="mb-xs">{sub.comments}</div>}
                            <div className="muted small-answers">
                              {(sub.answers || []).map((a) => (
                                <div key={a.id}>
                                  <strong>{a.question?.question_text}:</strong>{' '}
                                  {a.rating_value !== null ? `${a.rating_value}/5` : a.answer_text}
                                </div>
                              ))}
                            </div>
                          </td>
                          <td>
                            {new Date(sub.submitted_at).toLocaleString()}
                            {sub.updated_at && (
                              <div className="muted">Edited: {new Date(sub.updated_at).toLocaleString()}</div>
                            )}
                          </td>
                          {isAdmin && (
                            <td className="no-print">
                              <button
                                type="button"
                                className="btn btn-sm btn-danger-outline"
                                onClick={() => handleDeleteResponse(sub.id)}
                              >
                                Delete
                              </button>
                            </td>
                          )}
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          </>
        )
      )}
    </div>
  );
}
