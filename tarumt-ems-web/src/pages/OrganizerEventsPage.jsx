/**
 * Author: CHEE CHUUN MUN
 * Module: Module 2 - Event Planning and Approval
 */

import { Navigate } from 'react-router-dom'
import EventPlanningWorkspace from '../components/EventPlanningWorkspace'
import { useAuth } from '../context/useAuth'
import { roleOf } from '../lib/roles'
import EventPlanningPage from './EventPlanningPage'

export default function OrganizerEventsPage() {
  const { user } = useAuth()
  return roleOf(user) === 'admin'
    ? <Navigate to="/admin/events?tab=events" replace />
    : <EventPlanningWorkspace Page={EventPlanningPage} />
}
