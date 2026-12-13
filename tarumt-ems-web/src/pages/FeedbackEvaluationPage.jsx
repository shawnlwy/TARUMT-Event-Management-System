/**
 * Author: [Your Full Name]
 * Module: Module 5 - Event Feedback & Evaluation Module
 * Description: Integrated Module 5 page mounted inside Module 4's Layout, Router, and Sanctum AuthContext.
 *              - Members only see events they are registered for (Participant) or approved as staff for (Event Staff).
 *              - Organizers only see their own events to manage forms and review analytics/evaluations.
 */

import { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { useAuth } from '../context/useAuth';
import { feedbackApi } from '../services/feedbackApi';
import FormBuilderPanel from '../components/FormBuilderPanel';
import FeedbackSubmissionPanel from '../components/FeedbackSubmissionPanel';
import AnalyticsReportPanel from '../components/AnalyticsReportPanel';
import StarRating from '../components/StarRating';
import '../styles/module5.css';

function groupEventsByYearMonth(items, ascending = true) {
  const sorted = [...items].sort((a, b) => {
    const ta = a.event?.event_date ? new Date(a.event.event_date).getTime() : Number.MAX_SAFE_INTEGER;
    const tb = b.event?.event_date ? new Date(b.event.event_date).getTime() : Number.MAX_SAFE_INTEGER;
    return ascending ? ta - tb : tb - ta;
  });

  const groups = [];
  const map = new Map();

  for (const item of sorted) {
    const raw = item.event?.event_date;
    let key = 'tba';
    let label = 'Date TBA';

    if (raw) {
      const d = new Date(raw);
      if (!Number.isNaN(d.getTime())) {
        key = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
        label = d.toLocaleDateString(undefined, { month: 'long', year: 'numeric' });
      }
    }

    if (!map.has(key)) {
      const group = { key, label, items: [] };
      map.set(key, group);
      groups.push(group);
    }
    map.get(key).items.push(item);
  }

  return groups;
}

function formatCardDateParts(isoString) {
  if (!isoString) return { monthShort: 'TBA', day: '--', full: 'Date TBA' };
  const d = new Date(isoString);
  if (Number.isNaN(d.getTime())) return { monthShort: 'TBA', day: '--', full: 'Date TBA' };
  return {
    monthShort: d.toLocaleDateString(undefined, { month: 'short' }).toUpperCase(),
    day: String(d.getDate()).padStart(2, '0'),
    full: d.toLocaleDateString(undefined, { weekday: 'short', day: 'numeric', month: 'short', year: 'numeric' }),
  };
}

export default function FeedbackEvaluationPage() {
  const { user } = useAuth();
  const { eventId: routeEventId } = useParams();

  const roleName = (typeof user?.role === 'string' ? user.role : user?.role?.name || '').toLowerCase();
  const isManager = roleName === 'organizer' || roleName === 'admin';

  const [items, setItems] = useState([]);
  const [statusFilter, setStatusFilter] = useState('all');
  const [selectedEventId, setSelectedEventId] = useState(routeEventId ? Number(routeEventId) : null);
  const [activeTab, setActiveTab] = useState(isManager ? 'analytics' : 'submit');
  const [myHistoryCount, setMyHistoryCount] = useState(null);
  const [loadingEvents, setLoadingEvents] = useState(false);
  const [loadError, setLoadError] = useState(null);

  const loadForms = async () => {
    setLoadingEvents(true);
    setLoadError(null);
    try {
      const [res, histRes] = await Promise.all([
        feedbackApi.listForms(),
        !isManager ? feedbackApi.mySubmissions().catch(() => null) : Promise.resolve(null),
      ]);
      if (histRes?.data?.data) {
        setMyHistoryCount(histRes.data.data.length);
      }
      const list = res.data.data || [];
      setItems(list);
      if (list.length > 0) {
        const preferredId = routeEventId ? Number(routeEventId) : selectedEventId;
        if (preferredId && list.some((i) => i.event.id === preferredId)) {
          setSelectedEventId(preferredId);
        } else {
          const eligibleFirst = list.find((i) => i.eligibility?.eligible && i.feedback_form);
          const withForm = list.find((i) => i.feedback_form);
          setSelectedEventId((eligibleFirst || withForm || list[0]).event.id);
        }
      } else {
        setSelectedEventId(null);
      }
    } catch (err) {
      setLoadError(err.response?.data?.message || 'Failed to load events and feedback forms.');
    } finally {
      setLoadingEvents(false);
    }
  };

  useEffect(() => {
    if (user) {
      loadForms();
      setActiveTab(isManager ? 'analytics' : 'submit');
    }
  }, [user?.id, routeEventId]);

  const statusOptions = (() => {
    const counts = new Map();
    for (const item of items) {
      const st = (item.event?.status || 'unknown').toLowerCase();
      counts.set(st, (counts.get(st) || 0) + 1);
    }
    const preferredOrder = ['completed', 'published', 'approved', 'pending_approval', 'revision_requested', 'draft', 'cancelled'];
    const ordered = [
      ...preferredOrder.filter((s) => counts.has(s)),
      ...[...counts.keys()].filter((s) => !preferredOrder.includes(s)),
    ];
    return [
      { value: 'all', label: 'All', count: items.length },
      ...ordered.map((s) => ({
        value: s,
        label: s.replace(/_/g, ' ').replace(/\b\w/g, (c) => c.toUpperCase()),
        count: counts.get(s),
      })),
    ];
  })();

  const filteredItems =
    statusFilter === 'all'
      ? items
      : items.filter((item) => (item.event?.status || '').toLowerCase() === statusFilter);

  // Build ordered sidebar sections:
  // - In "All": Upcoming / Published (non-completed) on top (current -> future), Completed at the bottom.
  // - In a specific status filter: single section ordered current -> future.
  const sidebarSections = (() => {
    if (statusFilter === 'all') {
      const activeEvents = filteredItems.filter((i) => (i.event?.status || '').toLowerCase() !== 'completed');
      const completedEvents = filteredItems.filter((i) => (i.event?.status || '').toLowerCase() === 'completed');
      const sections = [];
      if (activeEvents.length > 0) {
        sections.push({
          key: 'upcoming',
          title: 'Upcoming / Published',
          groups: groupEventsByYearMonth(activeEvents, true),
        });
      }
      if (completedEvents.length > 0) {
        sections.push({
          key: 'completed',
          title: 'Completed',
          groups: groupEventsByYearMonth(completedEvents, true),
        });
      }
      return sections;
    }

    return [
      {
        key: statusFilter,
        title: null,
        groups: groupEventsByYearMonth(filteredItems, true),
      },
    ];
  })();

  const orderedFilteredItems = sidebarSections.flatMap((sec) => sec.groups.flatMap((g) => g.items));

  const selectedItem =
    orderedFilteredItems.find((i) => i.event.id === selectedEventId) || orderedFilteredItems[0] || null;
  const routeEventNotInvolved =
    !loadingEvents && routeEventId && !items.some((i) => i.event.id === Number(routeEventId));

  return (
    <div className="m5-page">
      <div className="m5-header no-print">
        <div>
          <h2 className="m5-heading">Event Feedback &amp; Evaluation</h2>
          <p className="m5-muted">
            {isManager
              ? 'Manage feedback forms and review Participant Event Feedback & Staff Organizer Evaluations for your events.'
              : 'Only events you are involved in as a registered participant (after QR check-in) or approved event staff (after event ends) appear here.'}
          </p>
        </div>
        {isManager ? (
          <Link to="/organizer/analytics" className="venue-overview-link ms-auto">
            <i className="bi bi-graph-up me-1" aria-hidden="true" /> Event Analytics
          </Link>
        ) : (
          <Link to="/events" className="btn btn-outline-secondary btn-sm">
            ← Back to Events
          </Link>
        )}
      </div>

      {loadError && <div className="m5-alert m5-alert-error mb-3">{loadError}</div>}

      {!isManager && (
        <nav className="tabs no-print mb-3" aria-label="Member feedback tabs">
          <button
            type="button"
            className={`tab-btn ${activeTab === 'submit' ? 'tab-active' : ''}`}
            onClick={() => setActiveTab('submit')}
          >
            Submit Feedback &amp; Evaluation
          </button>
          <button
            type="button"
            className={`tab-btn ${activeTab === 'history' ? 'tab-active' : ''}`}
            onClick={() => setActiveTab('history')}
          >
            My Submitted Feedback &amp; Evaluations{myHistoryCount !== null ? ` (${myHistoryCount})` : ''}
          </button>
        </nav>
      )}

      {routeEventNotInvolved && (
        <div className="alert alert-warning mb-3">
          You are not registered as a participant or approved as event staff for Event #{routeEventId}. Only events you
          are involved in appear below.
        </div>
      )}

      {!isManager && activeTab === 'history' ? (
        <FeedbackSubmissionPanel
          mode="history"
          selectedItem={selectedItem}
          currentUser={user}
          onRefresh={loadForms}
          onHistoryCountChange={setMyHistoryCount}
        />
      ) : !loadingEvents && items.length === 0 ? (
        <div className="card">
          <h3>No Events Available for Feedback &amp; Evaluation</h3>
          <p className="muted mt-xs">
            {isManager
              ? 'You do not have any events assigned to manage yet.'
              : 'You are not currently registered as a participant or approved as event staff for any event.'}
          </p>
          <div className="mt-sm">
            <Link to={roleName === 'organizer' ? '/organizer/events' : '/events'} className="btn btn-primary">
              {roleName === 'organizer' ? 'My Events' : 'Browse Events'}
            </Link>
          </div>
        </div>
      ) : (
        <div className="m5-workspace">
          <aside className="m5-sidebar no-print">
            <div className="m5-sidebar-header">
              <h3 className="m5-subheading">
                {isManager
                  ? `My Events (${filteredItems.length})`
                  : `My Involved Events (${filteredItems.length})`}
              </h3>
              <button type="button" className="m5-btn m5-btn-sm" onClick={loadForms} disabled={loadingEvents}>
                {loadingEvents ? '…' : '↻'}
              </button>
            </div>

            {statusOptions.length > 2 && (
              <div className="m5-status-filters" role="group" aria-label="Filter events by status">
                {statusOptions.map((opt) => (
                  <button
                    key={opt.value}
                    type="button"
                    className={`m5-filter-pill ${statusFilter === opt.value ? 'm5-filter-pill-active' : ''}`}
                    onClick={() => setStatusFilter(opt.value)}
                  >
                    <span>{opt.label}</span>
                    <span className="m5-filter-count">{opt.count}</span>
                  </button>
                ))}
              </div>
            )}

            {filteredItems.length === 0 ? (
              <div className="card">
                <p className="muted">No events match this status filter.</p>
                <button
                  type="button"
                  className="btn btn-sm btn-secondary mt-xs"
                  onClick={() => setStatusFilter('all')}
                >
                  Show All Events
                </button>
              </div>
            ) : (
              <div className="m5-event-groups">
                {sidebarSections.map((section) => (
                  <div key={section.key} className="m5-section-block">
                    {section.title && (
                      <div className={`m5-section-label m5-section-${section.key}`}>
                        {section.title}
                      </div>
                    )}
                    {section.groups.map((group) => (
                      <div key={`${section.key}-${group.key}`} className="m5-month-group">
                        <div className="m5-month-header">
                          <span>{group.label}</span>
                          <span className="m5-month-count">{group.items.length}</span>
                        </div>

                        <div className="m5-event-list">
                          {group.items.map((item) => {
                            const isSelected = selectedItem?.event.id === item.event.id;
                            const elig = item.eligibility || {};
                            const dateParts = formatCardDateParts(item.event.event_date);
                            return (
                              <button
                                key={item.event.id}
                                type="button"
                                className={`m5-event-card ${isSelected ? 'm5-event-card-active' : ''}`}
                                onClick={() => setSelectedEventId(item.event.id)}
                              >
                                <div className="m5-event-card-layout">
                                  <div className="m5-date-stub">
                                    <span className="m5-date-month">{dateParts.monthShort}</span>
                                    <span className="m5-date-day">{dateParts.day}</span>
                                  </div>

                                  <div className="m5-event-card-body">
                                    <div className="row-between">
                                      {!isManager ? (
                                        <span className={`badge ${elig.is_event_staff ? 'badge-role' : 'badge-success'}`}>
                                          {elig.is_event_staff ? 'Event Staff' : 'Participant'}
                                        </span>
                                      ) : (
                                        <span
                                          className={`badge ${
                                            item.event.status === 'completed' ? 'badge-info' : 'badge-warning'
                                          }`}
                                        >
                                          {item.event.status === 'completed' ? 'Completed' : item.event.status}
                                        </span>
                                      )}

                                      {!isManager && !elig.is_event_staff && (
                                        <span className={`badge ${elig.attended ? 'badge-info' : 'badge-warning'}`}>
                                          {elig.attended ? 'QR Scanned ✓' : 'QR Not Scanned'}
                                        </span>
                                      )}

                                      {!isManager && elig.is_event_staff && (
                                        <span className={`badge ${elig.event_ended ? 'badge-info' : 'badge-warning'}`}>
                                          {elig.event_ended ? 'Event Ended' : item.event.status}
                                        </span>
                                      )}

                                      {isManager &&
                                        (() => {
                                          const expired = Boolean(
                                            item.feedback_form &&
                                              (item.feedback_form.is_expired ||
                                                (item.feedback_form.closes_at &&
                                                  new Date(item.feedback_form.closes_at).getTime() <= Date.now()))
                                          );
                                          const open = Boolean(item.feedback_form?.is_open) && !expired;
                                          return (
                                            <span
                                              className={`badge ${
                                                item.feedback_form
                                                  ? open
                                                    ? 'badge-success'
                                                    : expired
                                                    ? 'badge-warning'
                                                    : 'badge-muted'
                                                  : 'badge-muted'
                                              }`}
                                            >
                                              {item.feedback_form ? (open ? 'Form Open' : expired ? 'Expired' : 'Closed') : 'No Form'}
                                            </span>
                                          );
                                        })()}
                                    </div>

                                    <div className="m5-event-title">{item.event.title}</div>
                                    <div className="m5-event-date-line">{dateParts.full}</div>

                                    <div className="row-between mt-xs">
                                      {item.rating_stats && item.rating_stats.total_responses > 0 ? (
                                        <div className="row gap-xs">
                                          <StarRating value={item.rating_stats.average_rating} readOnly size="sm" />
                                          <small className="muted">
                                            {item.rating_stats.average_rating} ({item.rating_stats.total_responses})
                                          </small>
                                        </div>
                                      ) : (
                                        <small className="muted">No ratings yet</small>
                                      )}
                                      {item.has_submitted && <span className="badge badge-success">Submitted</span>}
                                    </div>
                                  </div>
                                </div>
                              </button>
                            );
                          })}
                        </div>
                      </div>
                    ))}
                  </div>
                ))}
              </div>
            )}
          </aside>

          <section className="m5-main">
            {isManager && (
              <nav className="tabs no-print">
                <button
                  type="button"
                  className={`tab-btn ${activeTab === 'analytics' ? 'tab-active' : ''}`}
                  onClick={() => setActiveTab('analytics')}
                >
                  Analytics, Observer &amp; Report
                </button>
                <button
                  type="button"
                  className={`tab-btn ${activeTab === 'builder' ? 'tab-active' : ''}`}
                  onClick={() => setActiveTab('builder')}
                >
                  {roleName === 'admin' ? 'Manage Organizer Evaluation Questions' : 'Manage Form & Questions'}
                </button>
              </nav>
            )}

            {!isManager && (
              <FeedbackSubmissionPanel
                mode="submit"
                selectedItem={selectedItem}
                currentUser={user}
                onRefresh={loadForms}
                onHistoryCountChange={setMyHistoryCount}
              />
            )}

            {isManager && activeTab === 'builder' && (
              <FormBuilderPanel
                selectedItem={selectedItem}
                currentUser={user}
                onRefresh={loadForms}
              />
            )}

            {isManager && activeTab === 'analytics' && (
              <AnalyticsReportPanel
                selectedItem={selectedItem}
                currentUser={user}
                onRefresh={loadForms}
              />
            )}
          </section>
        </div>
      )}
    </div>
  );
}
