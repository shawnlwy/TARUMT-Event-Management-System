/**
 * Author: [Your Full Name]
 * Module: Module 5 - Event Feedback & Evaluation Module
 * Description: Integrated Module 5 page mounted inside Module 4's Layout, Router, and Sanctum AuthContext.
 */

import { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { feedbackApi } from '../services/feedbackApi';
import FormBuilderPanel from '../components/FormBuilderPanel';
import FeedbackSubmissionPanel from '../components/FeedbackSubmissionPanel';
import AnalyticsReportPanel from '../components/AnalyticsReportPanel';
import StarRating from '../components/StarRating';
import '../styles/module5.css';

export default function FeedbackEvaluationPage() {
  const { user } = useAuth();
  const { eventId: routeEventId } = useParams();

  const roleName = (typeof user?.role === 'string' ? user.role : user?.role?.name || '').toLowerCase();
  const isManager = roleName === 'organizer' || roleName === 'admin';

  const [items, setItems] = useState([]);
  const [selectedEventId, setSelectedEventId] = useState(routeEventId ? Number(routeEventId) : null);
  const [activeTab, setActiveTab] = useState(isManager ? 'analytics' : 'submit');
  const [loadingEvents, setLoadingEvents] = useState(false);
  const [loadError, setLoadError] = useState(null);

  const loadForms = async () => {
    setLoadingEvents(true);
    setLoadError(null);
    try {
      const res = await feedbackApi.listForms();
      const list = res.data.data || [];
      setItems(list);
      if (list.length > 0) {
        const preferredId = routeEventId ? Number(routeEventId) : selectedEventId;
        if (preferredId && list.some((i) => i.event.id === preferredId)) {
          setSelectedEventId(preferredId);
        } else {
          // Prefer a completed event with a feedback form first
          const completed = list.find((i) => i.event.status === 'completed' && i.feedback_form);
          setSelectedEventId((completed || list[0]).event.id);
        }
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

  const selectedItem = items.find((i) => i.event.id === selectedEventId) || items[0] || null;

  return (
    <div className="m5-page">
      <div className="m5-header no-print">
        <div>
          <h2 className="m5-heading">Event Feedback &amp; Evaluation</h2>
          <p className="m5-muted">
            Post-event evaluation module · Participants evaluate completed events · Approved event staff evaluate the
            organizer · Organizers review analytics &amp; reports
          </p>
        </div>
        <Link to="/events" className="btn btn-outline-secondary btn-sm">
          ← Back to Events
        </Link>
      </div>

      {loadError && <div className="m5-alert m5-alert-error">{loadError}</div>}

      <div className="m5-workspace">
        <aside className="m5-sidebar no-print">
          <div className="m5-sidebar-header">
            <h3 className="m5-subheading">Events ({items.length})</h3>
            <button type="button" className="m5-btn m5-btn-sm" onClick={loadForms} disabled={loadingEvents}>
              {loadingEvents ? '…' : '↻'}
            </button>
          </div>

          {items.length === 0 ? (
            <p className="m5-muted">No events found.</p>
          ) : (
            <div className="m5-event-list">
              {items.map((item) => {
                const isSelected = selectedItem?.event.id === item.event.id;
                return (
                  <button
                    key={item.event.id}
                    type="button"
                    className={`m5-event-card ${isSelected ? 'm5-event-card-active' : ''}`}
                    onClick={() => setSelectedEventId(item.event.id)}
                  >
                    <div className="row-between">
                      <span
                        className={`badge ${
                          item.event.status === 'completed' ? 'badge-info' : 'badge-warning'
                        }`}
                      >
                        {item.event.status === 'completed' ? 'Completed' : item.event.status}
                      </span>
                      {item.eligibility?.is_event_staff && (
                        <span className="badge badge-role">Event Staff</span>
                      )}
                      {item.feedback_form ? (
                        <span
                          className={`badge ${item.feedback_form.is_open ? 'badge-success' : 'badge-muted'}`}
                        >
                          {item.feedback_form.is_open ? 'Form Open' : 'Closed'}
                        </span>
                      ) : (
                        <span className="badge badge-muted">No Form</span>
                      )}
                    </div>
                    <div className="m5-event-title">{item.event.title}</div>
                    {item.rating_stats && item.rating_stats.total_responses > 0 ? (
                      <div className="row gap-xs mt-xs">
                        <StarRating value={item.rating_stats.average_rating} readOnly size="sm" />
                        <small className="muted">
                          {item.rating_stats.average_rating} ({item.rating_stats.total_responses})
                        </small>
                      </div>
                    ) : (
                      <small className="muted">No ratings yet</small>
                    )}
                  </button>
                );
              })}
            </div>
          )}
        </aside>

        <section className="m5-main">
          <nav className="tabs no-print">
            <button
              type="button"
              className={`tab-btn ${activeTab === 'submit' ? 'tab-active' : ''}`}
              onClick={() => setActiveTab('submit')}
            >
              Submit Feedback &amp; Rating
            </button>
            <button
              type="button"
              className={`tab-btn ${activeTab === 'builder' ? 'tab-active' : ''}`}
              onClick={() => setActiveTab('builder')}
            >
              Manage Form &amp; Questions
            </button>
            <button
              type="button"
              className={`tab-btn ${activeTab === 'analytics' ? 'tab-active' : ''}`}
              onClick={() => setActiveTab('analytics')}
            >
              Analytics, Observer &amp; Report
            </button>
          </nav>

          {activeTab === 'submit' && (
            <FeedbackSubmissionPanel
              selectedItem={selectedItem}
              currentUser={user}
              onRefresh={loadForms}
            />
          )}
          {activeTab === 'builder' && (
            <FormBuilderPanel selectedItem={selectedItem} onRefresh={loadForms} />
          )}
          {activeTab === 'analytics' && (
            <AnalyticsReportPanel
              selectedItem={selectedItem}
              currentUser={user}
              onRefresh={loadForms}
            />
          )}
        </section>
      </div>
    </div>
  );
}
