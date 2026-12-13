/**
 * Author: CHEE CHUUN MUN
 * Module: Module 2 - Event Planning and Approval
 */

import { useCallback, useState } from 'react'
import { useUi } from '../context/useUi'
import FeedbackDialog from './FeedbackDialog'
import '../styles/event-planning.css'
import '../styles/venue.css'
import '../styles/admin-directory.css'
import '../styles/organizer-events.css'

export default function EventPlanningWorkspace({ Page }) {
  const { notify } = useUi()
  const [error, setError] = useState('')

  const report = useCallback((message, type = 'success') => {
    if (type === 'error') setError(message)
    else notify(message, type)
  }, [notify])

  return (
    <section className="event-planning organizer-planning">
      <Page notify={report} />
      {error && <FeedbackDialog variant="error" messages={Array.isArray(error) ? error : [error]} onClose={() => setError('')} />}
    </section>
  )
}
