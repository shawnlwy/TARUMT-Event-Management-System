export const pendingModules = [
  { number: 4, title: 'Registration & Attendance', navLabel: 'Registration & Attendance', path: '/modules/registration-attendance' },
  { number: 2, title: 'Event Planning & Approval', navLabel: 'Event Planning', path: '/modules/event-planning' },
  { number: 3, title: 'Venue & Resource Management', navLabel: 'Venues & Resources', path: '/modules/venues-resources' },
  { number: 5, title: 'Feedback & Evaluation', navLabel: 'Feedback & Evaluation', path: '/modules/feedback' },
]

export function dashboardSections(role) {
  const management = pendingModules.filter(({ number }) => number === 2 || number === 3)
  const feedback = pendingModules.find(({ number }) => number === 5)
  const pendingCard = (module) => ({
    title: module.title,
    description: 'Awaiting module integration.',
    pending: true,
    links: [{ to: module.path, label: module.navLabel }],
  })
  const browse = { to: '/modules/registration-attendance', label: 'Browse Events' }
  const registrations = { to: '/modules/registration-attendance', label: 'My Registrations' }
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
        { title: 'Registration & Attendance', description: 'Oversee all events and attendance reports.', links: [{ to: '/modules/registration-attendance', label: 'All Events' }] },
        ...management.map(pendingCard),
        pendingCard(feedback),
      ],
    },
  ]
  if (role === 'organizer') return [
    {
      title: 'Event Management',
      cards: [
        { title: 'Registration & Attendance', description: 'Manage your events, participants and attendance.', links: [{ to: '/modules/registration-attendance', label: 'My Events' }] },
        ...management.map(pendingCard),
      ],
    },
    {
      title: 'Event Participation',
      cards: [
        { title: 'Campus Events', description: 'Discover and join events organized by others.', links: [browse, registrations] },
        pendingCard(feedback),
      ],
    },
  ]
  if (role === 'member') return [
    {
      title: 'Event Participation',
      cards: [
        { title: 'Campus Events', description: 'Discover events, register and view your tickets.', links: [browse, registrations] },
        { title: 'Event Staff', description: 'Apply to help at events and view your assignments.', links: [{ to: '/modules/registration-attendance', label: 'Staff Events' }] },
        pendingCard(feedback),
      ],
    },
  ]
  return []
}
