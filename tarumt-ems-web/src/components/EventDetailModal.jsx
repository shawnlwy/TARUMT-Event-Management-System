import { formatDateTime } from '../api/client'
import StatusBadge from './StatusBadge'

export default function EventDetailModal({ event, onClose }) {
  if (!event) return null

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div className="modal modal-lg" onClick={(e) => e.stopPropagation()}>
        <div className="modal-header">
          <div>
            <h3>{event.title}</h3>
            <div className="actions-row" style={{ marginTop: '0.35rem' }}>
              <StatusBadge status={event.status} />
              {event.category?.name && <span className="badge badge-indigo">{event.category.name}</span>}
              {event.series?.name && (
                <span className="badge badge-slate">
                  Series: {event.series.name}
                  {event.edition_label ? ` (${event.edition_label})` : ''}
                </span>
              )}
            </div>
          </div>
          <button className="btn btn-ghost btn-sm" onClick={onClose}>
            ✕
          </button>
        </div>

        <div className="modal-body">
          {event.cancellation_reason && (
            <div className="alert alert-error">
              <strong>Cancellation / Rejection Reason:</strong> {event.cancellation_reason}
            </div>
          )}

          {event.suspension_reason && (
            <div className="alert alert-error">
              <strong>Suspension Reason:</strong> {event.suspension_reason}
            </div>
          )}

          {event.banner_images?.length > 0 && (
            <div>
              <h4 style={{ margin: '0 0 0.5rem' }}>Event Banners</h4>
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(220px, 1fr))', gap: '0.65rem' }}>
                {event.banner_images.map((img) => (
                  <div key={img.id}>
                    <img
                      src={img.image_data}
                      alt={img.caption || event.title}
                      style={{ width: '100%', height: 150, objectFit: 'cover', borderRadius: 8, border: '1px solid var(--border)' }}
                    />
                    {img.caption && <div className="muted" style={{ marginTop: '0.2rem' }}>{img.caption}</div>}
                  </div>
                ))}
              </div>
            </div>
          )}

          <div>
            <p style={{ margin: 0, whiteSpace: 'pre-wrap' }}>{event.description}</p>
            <div className="muted" style={{ marginTop: '0.75rem', display: 'flex', gap: '1.25rem', flexWrap: 'wrap' }}>
              <span>Organizer: {event.organizer?.full_name || '—'}</span>
              <span>
                Registration: {event.requires_registration ? `Required (Max ${event.max_capacity ?? 'Unlimited'})` : 'Walk-in'}
              </span>
              <span>
                Venue: {event.requires_venue === false ? 'Online (No Venue)' : 'Physical Venue Required'}
              </span>
              {event.registration_deadline && <span>Deadline: {formatDateTime(event.registration_deadline)}</span>}
            </div>
          </div>

          <div>
            <h4 style={{ margin: '0 0 0.5rem' }}>Schedules &amp; Setup/Teardown Windows</h4>
            {event.schedules?.length ? (
              <div className="table-wrap">
                <table>
                  <thead>
                    <tr>
                      <th>Session</th>
                      <th>Setup Start</th>
                      <th>Event Start</th>
                      <th>Event End</th>
                      <th>Teardown End</th>
                    </tr>
                  </thead>
                  <tbody>
                    {event.schedules.map((s) => (
                      <tr key={s.id}>
                        <td>
                          <strong>{s.session_title}</strong>
                          {s.notes && <div className="muted">{s.notes}</div>}
                        </td>
                        <td>{formatDateTime(s.setup_start_datetime)}</td>
                        <td>{formatDateTime(s.start_datetime)}</td>
                        <td>{formatDateTime(s.end_datetime)}</td>
                        <td>{formatDateTime(s.teardown_end_datetime)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            ) : (
              <p className="muted">No schedules recorded.</p>
            )}
          </div>

          {event.resource_allocations?.length > 0 && (
            <div>
              <h4 style={{ margin: '0 0 0.5rem' }}>Resource Allocations</h4>
              <div className="table-wrap">
                <table>
                  <thead>
                    <tr>
                      <th>Resource</th>
                      <th>Window</th>
                      <th>Req / Appr</th>
                      <th>Ret / Miss</th>
                      <th>Status</th>
                    </tr>
                  </thead>
                  <tbody>
                    {event.resource_allocations.map((a) => (
                      <tr key={a.id}>
                        <td>
                          <strong>{a.resource?.name || `Resource #${a.resource_id}`}</strong>
                          {a.resource?.category && <div className="muted">{a.resource.category}</div>}
                        </td>
                        <td className="muted">
                          {formatDateTime(a.start_datetime)} → {formatDateTime(a.end_datetime)}
                        </td>
                        <td>
                          {a.quantity_requested} / {a.quantity_approved ?? '—'}
                        </td>
                        <td>
                          {a.quantity_returned ?? 0} / {a.quantity_missing ?? 0}
                        </td>
                        <td>
                          <StatusBadge status={a.status} />
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {event.gallery_images?.length > 0 && (
            <div>
              <h4 style={{ margin: '0 0 0.5rem' }}>Photographs Taken During Event</h4>
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(180px, 1fr))', gap: '0.65rem' }}>
                {event.gallery_images.map((img) => (
                  <div key={img.id}>
                    <img
                      src={img.image_data}
                      alt={img.caption || 'Event photo'}
                      style={{ width: '100%', height: 135, objectFit: 'cover', borderRadius: 8, border: '1px solid var(--border)' }}
                    />
                    {img.caption && <div className="muted" style={{ marginTop: '0.2rem' }}>{img.caption}</div>}
                  </div>
                ))}
              </div>
            </div>
          )}

          {event.previous_series_galleries?.length > 0 && (
            <div>
              <h4 style={{ margin: '0 0 0.5rem' }}>Previous Series Editions — Event Photographs</h4>
              <div style={{ display: 'flex', flexDirection: 'column', gap: '0.75rem' }}>
                {event.previous_series_galleries.map((pastEv) => (
                  <div key={pastEv.id} className="session-box">
                    <strong>
                      {pastEv.title}
                      {pastEv.edition_label ? ` (${pastEv.edition_label})` : ''}
                    </strong>
                    <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(160px, 1fr))', gap: '0.5rem' }}>
                      {(pastEv.gallery_images || []).map((img) => (
                        <div key={img.id}>
                          <img
                            src={img.image_data}
                            alt={img.caption || pastEv.title}
                            style={{ width: '100%', height: 120, objectFit: 'cover', borderRadius: 6 }}
                          />
                          {img.caption && <div className="muted">{img.caption}</div>}
                        </div>
                      ))}
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}

          {event.approvals?.length > 0 && (
            <div>
              <h4 style={{ margin: '0 0 0.5rem' }}>Approval History</h4>
              <div style={{ display: 'flex', flexDirection: 'column', gap: '0.5rem' }}>
                {event.approvals.map((ap) => (
                  <div key={ap.id} className="session-box">
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                      <StatusBadge status={ap.decision} />
                      <span className="muted">
                        {ap.admin?.full_name || 'Admin'} • {formatDateTime(ap.decided_at)}
                      </span>
                    </div>
                    {ap.remarks && <div style={{ fontSize: '0.88rem' }}>{ap.remarks}</div>}
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>

        <div className="modal-footer">
          <button className="btn btn-secondary" onClick={onClose}>
            Close
          </button>
        </div>
      </div>
    </div>
  )
}
