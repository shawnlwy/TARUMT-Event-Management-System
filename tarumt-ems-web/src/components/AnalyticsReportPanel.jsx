/**
 * Author: [Your Full Name]
 * Module: Module 5 - Event Feedback & Evaluation Module
 * Functions: 5. Response Management, 6. Feedback Analysis, 7. Statistics & Visualization, 8. Evaluation Report
 * Visibility:
 *   - Organizer: views Event Feedback (Participant) analytics, observer telemetry, responses, and reports ONLY.
 *   - Admin: views BOTH Event Feedback (Participant) AND Staff Organizer Evaluation analytics, observer telemetry, and reports.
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
  const [wsPreview, setWsPreview] = useState(null);
  const [evalTypeFilter, setEvalTypeFilter] = useState('');
  const [ratingFilter, setRatingFilter] = useState('');
  const [searchTerm, setSearchTerm] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(null);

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
      setAnalytics(analyticsRes.data.data);
      setResponses(responsesRes.data.data || []);

      // Load inter-module web service preview non-blockingly
      feedbackApi
        .getEventRatingWebService(event.id)
        .then((wsRes) => setWsPreview(wsRes.data))
        .catch(() => setWsPreview(null));
    } catch (err) {
      setError(err.response?.data?.message || 'Failed to load analytics.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    setAnalytics(null);
    setResponses([]);
    setWsPreview(null);
    loadData();
  }, [form?.id, canManage, ratingFilter, evalTypeFilter, isAdmin]);

  const handleSearch = (e) => {
    e.preventDefault();
    loadData();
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
    if (!window.confirm('Delete this feedback response? Observers will automatically recalculate statistics.')) return;
    try {
      await feedbackApi.deleteSubmission(submissionId);
      await onRefresh();
      await loadData();
    } catch (err) {
      setError(err.response?.data?.message || 'Failed to delete response.');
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
          <strong>Manage Form &amp; Questions</strong> tab above to create one, or select an event that says{' '}
          <strong>Form Open</strong> (such as <em>TAR UMT Full-Stack Web Security Workshop 2026</em>).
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
              {!canViewOrganizerEval && ' · Showing Participant Event Feedback only (Staff Organizer Evaluations are Admin-only)'}
            </p>
          </div>
          <div className="row gap-sm">
            <button type="button" className="btn btn-secondary" onClick={loadData} disabled={loading}>
              Refresh
            </button>
            <button type="button" className="btn btn-secondary" onClick={() => window.print()}>
              Print Report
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
                <span className="kpi-label">Participant Response Rate</span>
                <div className="kpi-value">{analytics.summary.response_rate_percent}%</div>
                <small className="muted">
                  {analytics.event_feedback.total_responses} of {analytics.summary.attended_participants} attended (
                  {analytics.summary.registered_participants} registered)
                </small>
              </div>

              <div className="kpi-card">
                <span className="kpi-label">Low-Rating Alerts (≤ 2★)</span>
                <div className="kpi-value">{analytics.summary.low_rating_count}</div>
                <small className="muted">Monitored by LowRatingAlertObserver</small>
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

            {/* Observer Pattern Activity Panel */}
            <div className="card observer-card">
              <h3>Observer Pattern Live Telemetry</h3>
              <p className="muted">
                Real-time state updated by <code>RatingStatisticsObserver</code>, <code>LowRatingAlertObserver</code>,
                and <code>EvaluationAuditObserver</code>.
              </p>

              <div className="two-col mt-sm">
                <div>
                  <h4>Low-Rating Alerts ({analytics.observer_activity.low_rating_alerts.length})</h4>
                  {analytics.observer_activity.low_rating_alerts.length === 0 ? (
                    <p className="muted">No low-rating alerts recorded.</p>
                  ) : (
                    <div className="stack-xs">
                      {analytics.observer_activity.low_rating_alerts.map((alert) => (
                        <div key={alert.id} className="alert-item">
                          <strong>{alert.overall_rating} ★ Low Rating</strong>{' '}
                          <span className="badge badge-warning">
                            {alert.evaluation_label || 'Participant Event Feedback'}
                          </span>
                          {alert.comments_preview && <p className="muted">&ldquo;{alert.comments_preview}&rdquo;</p>}
                        </div>
                      ))}
                    </div>
                  )}
                </div>

                <div>
                  <h4>Evaluation Audit Log ({analytics.observer_activity.audit_log.length})</h4>
                  {analytics.observer_activity.audit_log.length === 0 ? (
                    <p className="muted">No observer audit events cached yet.</p>
                  ) : (
                    <div className="stack-xs">
                      {analytics.observer_activity.audit_log.slice(0, 6).map((entry, idx) => (
                        <div key={idx} className="audit-item">
                          <span className="badge badge-muted">{entry.action}</span>{' '}
                          <span
                            className={`badge ${
                              entry.evaluation_type === 'organizer' ? 'badge-role' : 'badge-success'
                            }`}
                          >
                            {entry.evaluation_type || 'event'}
                          </span>{' '}
                          <strong>{entry.user_name}</strong> ({entry.overall_rating} ★)
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              </div>
            </div>

            {/* Response Management Table */}
            <div className="card">
              <div className="card-header">
                <h3>
                  {canViewOrganizerEval
                    ? `All Feedback & Organizer Evaluations (${responses.length})`
                    : `Participant Event Feedback Responses (${responses.length})`}
                </h3>
                <form onSubmit={handleSearch} className="row gap-sm no-print">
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
                            <span
                              className={`badge ${
                                sub.evaluation_type === 'organizer' ? 'badge-role' : 'badge-success'
                              }`}
                            >
                              {sub.evaluation_type === 'organizer' ? 'Staff → Organizer' : 'Participant → Event'}
                            </span>
                          </td>
                          <td>
                            <strong>{sub.user?.full_name}</strong>
                            <div className="muted">
                              {sub.user?.university_id} · {sub.user?.role?.name}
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
                          <td>{new Date(sub.submitted_at).toLocaleString()}</td>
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

            {/* Inter-Module Web Service JSON Preview */}
            {wsPreview && (
              <div className="card no-print">
                <div className="card-header">
                  <div>
                    <h3>Inter-Module REST Web Service Preview</h3>
                    <p className="muted">
                      Live JSON from <code>GET /api/webservices/events/{event.id}/rating-summary</code>
                    </p>
                  </div>
                </div>
                <pre className="json-preview">{JSON.stringify(wsPreview, null, 2)}</pre>
              </div>
            )}
          </>
        )
      )}
    </div>
  );
}
