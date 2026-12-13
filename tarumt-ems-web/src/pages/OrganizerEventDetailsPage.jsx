import { useEffect, useState } from 'react'
import { Link, useLocation, useParams } from 'react-router-dom'
import api, { getErrorMessage } from '../api/client'
import { EventDetailContent } from '../components/EventDetailModal'
import FeedbackDialog from '../components/FeedbackDialog'
import PageHeader from '../components/PageHeader'
import StatusBadge from '../components/StatusBadge'

export default function OrganizerEventDetailsPage() {
  const { eventId } = useParams()
  const { search } = useLocation()
  const [event, setEvent] = useState(null)
  const [error, setError] = useState('')
  const [showError, setShowError] = useState(false)

  useEffect(() => {
    const controller = new AbortController()
    api.get('/events/' + eventId, { signal: controller.signal })
      .then(({ data }) => setEvent(data.event))
      .catch((failure) => {
        if (controller.signal.aborted) return
        const status = failure.response?.status
        setError(status === 403 || status === 404 ? 'This event is unavailable or you do not have permission to view it.'
          : getErrorMessage(failure, 'Could not load the event.'))
        setShowError(true)
      })
    return () => controller.abort()
  }, [eventId])

  return <main className="event-planning organizer-planning venue-module">
    <PageHeader title={event ? event.title || 'Untitled Draft' : 'Event Details'}
      actions={<Link className="venue-overview-link" to={'/organizer/events' + search}>Back to My Events</Link>}>
      {event && <div className="event-detail-pills">
        <StatusBadge status={event.status} />
        {[event.category?.name, event.series?.name, event.edition_label].filter(Boolean).join(' · ')}
      </div>}
    </PageHeader>
    {event ? <EventDetailContent event={event} className="organizer-detail-content" organizerView />
      : <p className="list-message" role={error ? 'alert' : 'status'}>{error || 'Loading event details…'}</p>}
    {showError && <FeedbackDialog variant="error" messages={[error]} onClose={() => setShowError(false)} />}
  </main>
}
