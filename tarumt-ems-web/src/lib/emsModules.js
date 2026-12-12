export const pendingModules = [
  { number: 4, title: 'Registration & Attendance', navLabel: 'Registration & Attendance', path: '/modules/registration-attendance' },
  { number: 2, title: 'Event Planning & Approval', navLabel: 'Event Planning', path: '/modules/event-planning' },
  { number: 3, title: 'Venue & Resource Management', navLabel: 'Venues & Resources', path: '/modules/venues-resources' },
  { number: 5, title: 'Feedback & Evaluation', navLabel: 'Feedback & Evaluation', path: '/modules/feedback' },
]

export function dashboardSections(role) {

  const feedback = { title: 'Feedback & Evaluation', description: 'View event feedback.', links: [{ to: '/feedback', label: 'Feedback' }] }
  const venues = { title: 'Venues', description: 'Find campus venues.', links: [
    { to: role === 'admin' ? '/venues' : '/organizer/venues', label: 'Venues' },
  ] }
  const browse = { to: '/events', label: 'Browse Events' }
  const registrations = { to: '/my/registrations', label: 'My Registrations' }
  if (role === 'admin') return [
    {
      title: 'Administration',
      cards: [
        { title: 'User Management', description: 'Manage user roles and account status.', links: [{ to: '/admin/users', label: 'Manage Users' }] },
        { title: 'Audit Log', description: 'Review recorded account changes.', links: [{ to: '/admin/audit-logs', label: 'View Audit Log' }] },
      ],
    },
    {
      title: 'Event Oversight',
      cards: [
        { title: 'Registration & Attendance', description: 'Oversee all events and attendance reports.', links: [{ to: '/organizer/events', label: 'All Events' }] },
        venues,
        feedback,
      ],
    },
  ]
  if (role === 'organizer') return [
    {
      title: 'Event Management',
      cards: [
        { title: 'Registration & Attendance', description: 'Manage your events, participants and attendance.', links: [{ to: '/organizer/events', label: 'My Events' }] },
        venues,
      ],
    },
    {
      title: 'Event Participation',
      cards: [
        { title: 'Campus Events', description: 'Discover and join events organized by others.', links: [browse, registrations] },
        feedback,
      ],
    },
  ]
  if (role === 'member') return [
    {
      title: 'Event Participation',
      cards: [
        { title: 'Campus Events', description: 'Discover events, register and view your tickets.', links: [browse, registrations] },
        { title: 'Event Staff', description: 'Apply to help at events and view your assignments.', links: [{ to: '/staff/events', label: 'Staff Events' }] },
        feedback,
      ],
    },
  ]
  return []
}
