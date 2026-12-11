/**
 * Author: [Your Full Name]
 * Module: Module 5 - Event Feedback & Evaluation Module
 * Description: Main React shell integrating Sanctum authentication, event list, Form/Question Builder,
 *              Participant Submission with live Observer telemetry, and Analytics & Evaluation Reports.
 */

import { useEffect, useState } from 'react';
import { feedbackApi } from './services/feedbackApi';
import FormBuilderPanel from './components/FormBuilderPanel';
import FeedbackSubmissionPanel from './components/FeedbackSubmissionPanel';
import AnalyticsReportPanel from './components/AnalyticsReportPanel';
import StarRating from './components/StarRating';

export default function App() {
  const [demoUsers, setDemoUsers] = useState([]);
  const [currentUser, setCurrentUser] = useState(() => {
    try {
      return JSON.parse(localStorage.getItem('ems_user') || 'null');
    } catch {
      return null;
    }
  });
  const [email, setEmail] = useState('organizer@tarumt.edu.my');
  const [password, setPassword] = useState('Password123!');
  const [authError, setAuthError] = useState(null);
  const [authBusy, setAuthBusy] = useState(false);

  const [items, setItems] = useState([]);
  const [selectedEventId, setSelectedEventId] = useState(null);
  const [activeTab, setActiveTab] = useState('analytics');
  const [loadingEvents, setLoadingEvents] = useState(false);

  const loadDemoUsers = async () => {
    try {
      const res = await feedbackApi.getDemoUsers();
      setDemoUsers(res.data.data || []);
    } catch {
      setDemoUsers([]);
    }
  };

  const loadForms = async () => {
    if (!localStorage.getItem('ems_token')) return;
    setLoadingEvents(true);
    try {
      const res = await feedbackApi.listForms();
      const list = res.data.data || [];
      setItems(list);
      if (list.length > 0 && !list.some((i) => i.event.id === selectedEventId)) {
        setSelectedEventId(list[0].event.id);
      }
    } catch (err) {
      if (err.response?.status === 401) {
        localStorage.removeItem('ems_token');
        localStorage.removeItem('ems_user');
        setCurrentUser(null);
      }
    } finally {
      setLoadingEvents(false);
    }
  };

  useEffect(() => {
    loadDemoUsers();
  }, []);

  useEffect(() => {
    if (currentUser) {
      loadForms();
      setActiveTab(currentUser.role === 'organizer' || currentUser.role === 'admin' ? 'analytics' : 'submit');
    } else {
      setItems([]);
    }
  }, [currentUser?.id]);

  const signInWith = async (targetEmail, targetPassword = 'Password123!') => {
    setAuthBusy(true);
    setAuthError(null);
    try {
      const res = await feedbackApi.login(targetEmail, targetPassword);
      const { token, user } = res.data.data;
      localStorage.setItem('ems_token', token);
      localStorage.setItem('ems_user', JSON.stringify(user));
      setCurrentUser(user);
    } catch (err) {
      setAuthError(err.response?.data?.message || 'Login failed. Check Laravel backend is running on port 8000.');
    } finally {
      setAuthBusy(false);
    }
  };

  const handleLoginSubmit = (e) => {
    e.preventDefault();
    signInWith(email, password);
  };

  const handleLogout = async () => {
    try {
      await feedbackApi.logout();
    } catch {
      // ignore if token already expired
    }
    localStorage.removeItem('ems_token');
    localStorage.removeItem('ems_user');
    setCurrentUser(null);
    setItems([]);
  };

  const selectedItem = items.find((i) => i.event.id === selectedEventId) || items[0] || null;

  return (
    <div className="app-shell">
      <header className="topbar no-print">
        <div className="topbar-brand">
          <div className="brand-badge">TAR UMT</div>
          <div>
            <h1>Event Feedback &amp; Evaluation Module</h1>
            <p className="topbar-sub">Module 5 · MVC + Eloquent ORM · Observer Pattern · REST Web Services</p>
          </div>
        </div>

        {currentUser && (
          <div className="topbar-user">
            <div className="user-meta">
              <strong>{currentUser.full_name}</strong>
              <span className="badge badge-role">{currentUser.role?.toUpperCase()}</span>
              <small>{currentUser.university_id}</small>
            </div>
            <button type="button" className="btn btn-light" onClick={handleLogout}>
              Sign Out
            </button>
          </div>
        )}
      </header>

      {!currentUser ? (
        <main className="login-page">
          <div className="login-card">
            <h2>Sign In to TAR UMT EMS</h2>
            <p className="muted">
              Authenticates via Laravel Sanctum Bearer Token so you can test Organizer, Admin, and Student/Staff RBAC.
            </p>

            {authError && <div className="alert alert-error">{authError}</div>}

            <form onSubmit={handleLoginSubmit} className="stack">
              <label className="field">
                <span>Email</span>
                <input type="email" required value={email} onChange={(e) => setEmail(e.target.value)} />
              </label>
              <label className="field">
                <span>Password</span>
                <input type="password" required value={password} onChange={(e) => setPassword(e.target.value)} />
              </label>
              <button type="submit" className="btn btn-primary" disabled={authBusy}>
                {authBusy ? 'Signing In...' : 'Sign In'}
              </button>
            </form>

            {demoUsers.length > 0 && (
              <div className="demo-accounts">
                <h4>Quick Demo Login (Password: <code>Password123!</code>)</h4>
                <div className="demo-grid">
                  {demoUsers.map((u) => (
                    <button
                      key={u.id}
                      type="button"
                      className="demo-btn"
                      disabled={authBusy}
                      onClick={() => signInWith(u.email, 'Password123!')}
                    >
                      <div className="row-between">
                        <strong>{u.full_name}</strong>
                        <span className="badge badge-info">{u.role}</span>
                      </div>
                      <small className="muted">{u.email}</small>
                    </button>
                  ))}
                </div>
              </div>
            )}
          </div>
        </main>
      ) : (
        <div className="workspace">
          <aside className="sidebar no-print">
            <div className="sidebar-header">
              <h3>University Events</h3>
              <button type="button" className="btn btn-sm" onClick={loadForms} disabled={loadingEvents}>
                ↻
              </button>
            </div>

            {items.length === 0 ? (
              <p className="muted">No events found. Run FeedbackModuleSeeder.</p>
            ) : (
              <div className="event-list">
                {items.map((item) => {
                  const isSelected = selectedItem?.event.id === item.event.id;
                  return (
                    <button
                      key={item.event.id}
                      type="button"
                      className={`event-card ${isSelected ? 'event-card-active' : ''}`}
                      onClick={() => setSelectedEventId(item.event.id)}
                    >
                      <div className="row-between">
                        <span className={`badge ${item.event.status === 'completed' ? 'badge-info' : 'badge-warning'}`}>
                          {item.event.status === 'completed' ? 'Completed' : item.event.status}
                        </span>
                        {item.feedback_form ? (
                          <span className={`badge ${item.feedback_form.is_open ? 'badge-success' : 'badge-muted'}`}>
                            {item.feedback_form.is_open ? 'Form Open' : 'Closed'}
                          </span>
                        ) : (
                          <span className="badge badge-muted">No Form</span>
                        )}
                      </div>
                      <div className="event-title">{item.event.title}</div>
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

            {demoUsers.length > 0 && (
              <div className="sidebar-switcher">
                <small className="muted">Quick Switch Role (RBAC Demo)</small>
                <div className="switcher-list">
                  {demoUsers.map((u) => (
                    <button
                      key={u.id}
                      type="button"
                      className={`switcher-btn ${u.id === currentUser.id ? 'switcher-active' : ''}`}
                      disabled={authBusy || u.id === currentUser.id}
                      onClick={() => signInWith(u.email, 'Password123!')}
                    >
                      <span>{u.full_name}</span>
                      <span className="badge badge-muted">{u.role}</span>
                    </button>
                  ))}
                </div>
              </div>
            )}
          </aside>

          <main className="main-content">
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
                currentUser={currentUser}
                onRefresh={loadForms}
              />
            )}
            {activeTab === 'builder' && (
              <FormBuilderPanel selectedItem={selectedItem} onRefresh={loadForms} />
            )}
            {activeTab === 'analytics' && (
              <AnalyticsReportPanel
                selectedItem={selectedItem}
                currentUser={currentUser}
                onRefresh={loadForms}
              />
            )}
          </main>
        </div>
      )}
    </div>
  );
}
