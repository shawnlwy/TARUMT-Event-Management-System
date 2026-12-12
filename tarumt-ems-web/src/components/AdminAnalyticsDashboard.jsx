/**
 * Author: [Your Full Name]
 * Module: Module 5 - Event Feedback & Evaluation Module
 * Description: System-wide Admin Home Chart Analytics Dashboard comparing Top 3 Events & Organizers
 *              (with Show More toggles) and separated Low Ratings (<= 2 stars) for Events vs. Organizers.
 */

import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { feedbackApi } from '../services/feedbackApi';
import StarRating from './StarRating';
import '../styles/module5.css';

const STATUS_COLORS = {
  completed: '#3fa796',
  published: '#e3b341',
  approved: '#60a5fa',
  pending_approval: '#a78bfa',
  draft: '#9195a1',
  cancelled: '#d9684e',
};

function StatusDonutChart({ statusBreakdown, total }) {
  const entries = Object.entries(statusBreakdown || {}).filter(([, count]) => count > 0);
  const radius = 54;
  const circumference = 2 * Math.PI * radius;
  let offset = 0;

  return (
    <div className="m5-donut-wrap">
      <svg viewBox="0 0 140 140" className="m5-donut-svg" role="img" aria-label="Event status breakdown">
        <circle cx="70" cy="70" r={radius} fill="none" stroke="rgba(237,232,219,0.08)" strokeWidth="18" />
        {entries.map(([status, count]) => {
          const frac = total > 0 ? count / total : 0;
          const dash = frac * circumference;
          const seg = (
            <circle
              key={status}
              cx="70"
              cy="70"
              r={radius}
              fill="none"
              stroke={STATUS_COLORS[status] || '#94a3b8'}
              strokeWidth="18"
              strokeDasharray={`${dash} ${circumference - dash}`}
              strokeDashoffset={-offset}
              transform="rotate(-90 70 70)"
            />
          );
          offset += dash;
          return seg;
        })}
        <text x="70" y="66" textAnchor="middle" className="m5-donut-total">
          {total}
        </text>
        <text x="70" y="84" textAnchor="middle" className="m5-donut-sub">
          EVENTS
        </text>
      </svg>

      <div className="m5-donut-legend">
        {entries.map(([status, count]) => {
          const pct = total > 0 ? Math.round((count / total) * 100) : 0;
          const label = status.replace(/_/g, ' ').replace(/\b\w/g, (c) => c.toUpperCase());
          return (
            <div key={status} className="m5-legend-item">
              <span className="m5-legend-dot" style={{ background: STATUS_COLORS[status] || '#94a3b8' }} />
              <span className="m5-legend-label">{label}</span>
              <span className="m5-legend-val">
                {count} ({pct}%)
              </span>
            </div>
          );
        })}
      </div>
    </div>
  );
}

export default function AdminAnalyticsDashboard({ compactHeader = false }) {
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  const [showAllOrganizers, setShowAllOrganizers] = useState(false);
  const [showAllEvents, setShowAllEvents] = useState(false);
  const [showAllLowEvents, setShowAllLowEvents] = useState(false);
  const [showAllLowOrganizers, setShowAllLowOrganizers] = useState(false);

  const loadOverview = async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await feedbackApi.getAdminOverview();
      setData(res.data.data);
    } catch (err) {
      setError(err.response?.data?.message || 'Failed to load admin analytics overview.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadOverview();
  }, []);

  if (loading && !data) {
    return (
      <div className="m5-page mb-4">
        <div className="card">Loading Admin Event &amp; Organizer Analytics...</div>
      </div>
    );
  }

  if (error) {
    return (
      <div className="m5-page mb-4">
        <div className="alert alert-error">{error}</div>
      </div>
    );
  }

  if (!data) return null;

  const {
    totals,
    status_breakdown,
    category_performance = [],
    event_rating_distribution,
    organizer_rating_distribution,
    event_performance,
    organizer_performance,
    low_event_rating_list = [],
    low_organizer_rating_list = [],
  } = data;

  const rankedOrganizers = [...organizer_performance].sort(
    (a, b) =>
      b.staff_organizer_avg - a.staff_organizer_avg ||
      b.participant_event_avg - a.participant_event_avg ||
      b.staff_evaluation_count - a.staff_evaluation_count
  );
  const visibleOrganizers = showAllOrganizers ? rankedOrganizers : rankedOrganizers.slice(0, 3);

  const rankedEvents = [...event_performance]
    .filter((e) => e.total_responses > 0 || e.status === 'completed')
    .sort(
      (a, b) =>
        b.event_avg_rating - a.event_avg_rating ||
        b.organizer_avg_rating - a.organizer_avg_rating ||
        b.total_responses - a.total_responses
    );
  const visibleEvents = showAllEvents ? rankedEvents : rankedEvents.slice(0, 3);

  const visibleLowEvents = showAllLowEvents ? low_event_rating_list : low_event_rating_list.slice(0, 3);
  const visibleLowOrganizers = showAllLowOrganizers ? low_organizer_rating_list : low_organizer_rating_list.slice(0, 3);

  return (
    <section className="m5-page m5-admin-overview">
      <div className="card-header mb-3">
        <div>
          <h3 className={compactHeader ? 'm5-subheading' : 'm5-heading'}>
            Admin Home — Events &amp; Organizers Analytics
          </h3>
          <p className="m5-muted">
            Live performance charts across all {totals.total_events} university events and {totals.total_organizers}{' '}
            organizers.
          </p>
        </div>
        <div className="row gap-sm">
          <button type="button" className="btn btn-secondary btn-sm" onClick={loadOverview} disabled={loading}>
            {loading ? 'Refreshing…' : '↻ Refresh Charts'}
          </button>
          <Link to="/feedback" className="btn btn-primary btn-sm">
            Open Feedback &amp; Evaluation →
          </Link>
        </div>
      </div>

      {/* KPI Cards (Events & Organizers + Separated Low Ratings for Event vs Organizer) */}
      <div className="kpi-grid mb-3">
        <div className="kpi-card">
          <span className="kpi-label">Events &amp; Organizers</span>
          <div className="kpi-value">{totals.total_events}</div>
          <small className="muted">
            {totals.completed_events} Completed · {totals.published_events} Published · {totals.total_organizers}{' '}
            Organizers
          </small>
        </div>
        <div className="kpi-card">
          <span className="kpi-label">Low Rating Events (Avg ≤ 2★)</span>
          <div className="kpi-value">{totals.low_event_ratings ?? low_event_rating_list.length}</div>
          <small className="muted">Events with overall event rating ≤ 2.0</small>
        </div>
        <div className="kpi-card">
          <span className="kpi-label">Low Rating Organizers (Avg ≤ 2★)</span>
          <div className="kpi-value">{totals.low_organizer_ratings ?? low_organizer_rating_list.length}</div>
          <small className="muted">Organizers with overall organizer rating ≤ 2.0</small>
        </div>
      </div>

      {/* Row 1: Top 3 Organizer Performance Chart + Top 3 Event Rating Comparison Chart (with Show More) */}
      <div className="two-col mb-3">
        <div className="card">
          <div className="card-header">
            <div>
              <h3>{showAllOrganizers ? 'All Organizers Performance Chart' : 'Top 3 Organizers Performance Chart'}</h3>
              <p className="muted">Ranked by Staff Organizer Rating &amp; Participant Event Rating</p>
            </div>
          </div>

          <div className="m5-chart-legend mb-2">
            <span>
              <i className="m5-legend-dot" style={{ background: '#e3b341' }} /> Organizer Rating (Staff)
            </span>
            <span>
              <i className="m5-legend-dot" style={{ background: '#3fa796' }} /> Event Rating (Participants)
            </span>
          </div>

          <div className="stack-sm">
            {visibleOrganizers.map((org, idx) => (
              <div key={org.organizer_id} className="m5-perf-row">
                <div className="row-between">
                  <div className="row gap-xs">
                    <span className="order-pill">#{idx + 1}</span>
                    <strong>{org.full_name}</strong>
                    <span className="badge badge-muted">{org.faculty || 'TAR UMT'}</span>
                  </div>
                  <small className="muted">
                    {org.completed_events}/{org.total_events} completed
                  </small>
                </div>

                <div className="m5-dual-bars mt-xs">
                  <div className="m5-mini-bar-row">
                    <span className="m5-mini-label">Organizer</span>
                    <div className="bar-track">
                      <div
                        className="bar-fill-gold"
                        style={{ width: `${(org.staff_organizer_avg / 5) * 100}%` }}
                      />
                    </div>
                    <span className="bar-meta">
                      {org.staff_evaluation_count > 0
                        ? `${org.staff_organizer_avg}★ (${org.staff_evaluation_count})`
                        : 'No evals'}
                    </span>
                  </div>
                  <div className="m5-mini-bar-row">
                    <span className="m5-mini-label">Events</span>
                    <div className="bar-track">
                      <div
                        className="bar-fill-teal"
                        style={{ width: `${(org.participant_event_avg / 5) * 100}%` }}
                      />
                    </div>
                    <span className="bar-meta">
                      {org.participant_feedback_count > 0
                        ? `${org.participant_event_avg}★ (${org.participant_feedback_count})`
                        : 'No feedback'}
                    </span>
                  </div>
                </div>
              </div>
            ))}
          </div>

          {rankedOrganizers.length > 3 && (
            <div className="mt-sm">
              <button
                type="button"
                className="btn btn-sm btn-secondary"
                onClick={() => setShowAllOrganizers((v) => !v)}
              >
                {showAllOrganizers ? 'Show Top 3 Only' : `Show More (${rankedOrganizers.length - 3} more)`}
              </button>
            </div>
          )}
        </div>

        <div className="card">
          <div className="card-header">
            <div>
              <h3>{showAllEvents ? 'All Events Rating Comparison Chart' : 'Top 3 Events Rating Comparison Chart'}</h3>
              <p className="muted">Click any event to open its full Feedback &amp; Evaluation report</p>
            </div>
          </div>

          <div className="m5-chart-legend mb-2">
            <span>
              <i className="m5-legend-dot" style={{ background: '#3fa796' }} /> Event Rating (Participants)
            </span>
            <span>
              <i className="m5-legend-dot" style={{ background: '#e3b341' }} /> Organizer Rating (Staff)
            </span>
          </div>

          <div className="stack-sm">
            {visibleEvents.map((ev, idx) => (
              <Link key={ev.event_id} to={`/events/${ev.event_id}/feedback`} className="m5-perf-row m5-perf-link">
                <div className="row-between">
                  <div className="row gap-xs">
                    <span className="order-pill">#{idx + 1}</span>
                    <strong>{ev.title}</strong>
                  </div>
                  <span className="badge badge-info">{ev.organizer_name}</span>
                </div>

                <div className="m5-dual-bars mt-xs">
                  <div className="m5-mini-bar-row">
                    <span className="m5-mini-label">Event</span>
                    <div className="bar-track">
                      <div
                        className="bar-fill-teal"
                        style={{ width: `${(ev.event_avg_rating / 5) * 100}%` }}
                      />
                    </div>
                    <span className="bar-meta">
                      {ev.event_response_count > 0 ? `${ev.event_avg_rating}★ (${ev.event_response_count})` : '—'}
                    </span>
                  </div>
                  <div className="m5-mini-bar-row">
                    <span className="m5-mini-label">Organizer</span>
                    <div className="bar-track">
                      <div
                        className="bar-fill-gold"
                        style={{ width: `${(ev.organizer_avg_rating / 5) * 100}%` }}
                      />
                    </div>
                    <span className="bar-meta">
                      {ev.organizer_response_count > 0
                        ? `${ev.organizer_avg_rating}★ (${ev.organizer_response_count})`
                        : '—'}
                    </span>
                  </div>
                </div>
              </Link>
            ))}
          </div>

          {rankedEvents.length > 3 && (
            <div className="mt-sm">
              <button
                type="button"
                className="btn btn-sm btn-secondary"
                onClick={() => setShowAllEvents((v) => !v)}
              >
                {showAllEvents ? 'Show Top 3 Only' : `Show More (${rankedEvents.length - 3} more)`}
              </button>
            </div>
          )}
        </div>
      </div>

      {/* Row 2: Separated Low Rating Events (overall avg <= 2) vs Low Rating Organizers (overall avg <= 2) */}
      <div className="two-col mb-3">
        <div className="card">
          <div className="card-header">
            <div>
              <h3>Low Rating Events (Overall ≤ 2★)</h3>
              <p className="muted">Events whose overall Event Rating average is 2.0 or below</p>
            </div>
            <span className="badge badge-warning">{low_event_rating_list.length} event(s)</span>
          </div>

          {visibleLowEvents.length === 0 ? (
            <p className="muted">No events currently have an overall rating ≤ 2.0.</p>
          ) : (
            <div className="stack-xs">
              {visibleLowEvents.map((ev, idx) => (
                <Link
                  key={ev.event_id}
                  to={`/events/${ev.event_id}/feedback`}
                  className="alert-item m5-perf-link"
                >
                  <div className="row-between">
                    <div className="row gap-xs">
                      <span className="order-pill">#{idx + 1}</span>
                      <strong>{ev.title}</strong>
                    </div>
                    <div className="row gap-xs">
                      <StarRating value={ev.event_avg_rating} readOnly size="sm" />
                      <strong>{ev.event_avg_rating} / 5</strong>
                    </div>
                  </div>
                  <div className="muted mt-xs">
                    Organizer: {ev.organizer_name} · {ev.category} · {ev.event_response_count} participant feedback(s)
                  </div>
                </Link>
              ))}
            </div>
          )}

          {low_event_rating_list.length > 3 && (
            <div className="mt-sm">
              <button
                type="button"
                className="btn btn-sm btn-secondary"
                onClick={() => setShowAllLowEvents((v) => !v)}
              >
                {showAllLowEvents ? 'Show Top 3 Only' : `Show More (${low_event_rating_list.length - 3} more)`}
              </button>
            </div>
          )}
        </div>

        <div className="card">
          <div className="card-header">
            <div>
              <h3>Low Rating Organizers (Overall ≤ 2★)</h3>
              <p className="muted">Organizers whose overall Organizer Evaluation average is 2.0 or below</p>
            </div>
            <span className="badge badge-warning">{low_organizer_rating_list.length} organizer(s)</span>
          </div>

          {visibleLowOrganizers.length === 0 ? (
            <p className="muted">No organizers currently have an overall rating ≤ 2.0.</p>
          ) : (
            <div className="stack-xs">
              {visibleLowOrganizers.map((org, idx) => (
                <div key={org.organizer_id} className="alert-item">
                  <div className="row-between">
                    <div className="row gap-xs">
                      <span className="order-pill">#{idx + 1}</span>
                      <strong>{org.full_name}</strong>
                      <span className="badge badge-muted">{org.faculty || 'TAR UMT'}</span>
                    </div>
                    <div className="row gap-xs">
                      <StarRating value={org.staff_organizer_avg} readOnly size="sm" />
                      <strong>{org.staff_organizer_avg} / 5</strong>
                    </div>
                  </div>
                  <div className="muted mt-xs">
                    {org.email} · {org.staff_evaluation_count} staff evaluation(s) · {org.completed_events} completed
                    event(s)
                  </div>
                </div>
              ))}
            </div>
          )}

          {low_organizer_rating_list.length > 3 && (
            <div className="mt-sm">
              <button
                type="button"
                className="btn btn-sm btn-secondary"
                onClick={() => setShowAllLowOrganizers((v) => !v)}
              >
                {showAllLowOrganizers ? 'Show Top 3 Only' : `Show More (${low_organizer_rating_list.length - 3} more)`}
              </button>
            </div>
          )}
        </div>
      </div>

      {/* Row 3: Feature #7 Category Performance Chart */}
      {category_performance.length > 0 && (
        <div className="card mb-3">
          <div className="card-header">
            <div>
              <h3>Category Performance Chart</h3>
              <p className="muted">
                Average Event Rating &amp; Organizer Rating grouped by university event category
              </p>
            </div>
          </div>

          <div className="m5-chart-legend mb-2">
            <span>
              <i className="m5-legend-dot" style={{ background: '#3fa796' }} /> Event Rating (Participants)
            </span>
            <span>
              <i className="m5-legend-dot" style={{ background: '#e3b341' }} /> Organizer Rating (Staff)
            </span>
          </div>

          <div className="m5-category-grid">
            {category_performance.map((cat) => (
              <div key={cat.category} className="m5-perf-row">
                <div className="row-between">
                  <strong>{cat.category}</strong>
                  <small className="muted">
                    {cat.completed_events}/{cat.total_events} completed
                  </small>
                </div>
                <div className="m5-dual-bars mt-xs">
                  <div className="m5-mini-bar-row">
                    <span className="m5-mini-label">Events</span>
                    <div className="bar-track">
                      <div
                        className="bar-fill-teal"
                        style={{ width: `${(cat.event_avg_rating / 5) * 100}%` }}
                      />
                    </div>
                    <span className="bar-meta">
                      {cat.event_response_count > 0
                        ? `${cat.event_avg_rating}★ (${cat.event_response_count})`
                        : 'No ratings'}
                    </span>
                  </div>
                  <div className="m5-mini-bar-row">
                    <span className="m5-mini-label">Organizers</span>
                    <div className="bar-track">
                      <div
                        className="bar-fill-gold"
                        style={{ width: `${(cat.organizer_avg_rating / 5) * 100}%` }}
                      />
                    </div>
                    <span className="bar-meta">
                      {cat.organizer_response_count > 0
                        ? `${cat.organizer_avg_rating}★ (${cat.organizer_response_count})`
                        : 'No evals'}
                    </span>
                  </div>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Row 4: Event Status Donut Chart + 1-5 Star Distribution Comparison */}
      <div className="two-col">
        <div className="card">
          <h3>Event Status Distribution</h3>
          <p className="muted mb-2">Proportion of completed vs. published university events</p>
          <StatusDonutChart statusBreakdown={status_breakdown} total={totals.total_events} />
        </div>

        <div className="card">
          <h3>Overall 1–5★ Rating Distribution</h3>
          <p className="muted mb-2">System-wide Event Feedback vs. Staff Organizer Evaluation ratings</p>
          <div className="chart-bars">
            {event_rating_distribution.map((evRow, idx) => {
              const orgRow = organizer_rating_distribution[idx] || { count: 0, percentage: 0 };
              return (
                <div key={evRow.rating} className="m5-dist-pair">
                  <span className="bar-label">{evRow.rating} ★</span>
                  <div className="m5-dual-bars">
                    <div className="m5-mini-bar-row">
                      <span className="m5-mini-label">Event</span>
                      <div className="bar-track">
                        <div className="bar-fill-teal" style={{ width: `${evRow.percentage}%` }} />
                      </div>
                      <span className="bar-meta">
                        {evRow.count} ({evRow.percentage}%)
                      </span>
                    </div>
                    <div className="m5-mini-bar-row">
                      <span className="m5-mini-label">Org</span>
                      <div className="bar-track">
                        <div className="bar-fill-gold" style={{ width: `${orgRow.percentage}%` }} />
                      </div>
                      <span className="bar-meta">
                        {orgRow.count} ({orgRow.percentage}%)
                      </span>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      </div>
    </section>
  );
}
