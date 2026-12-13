/**
 * Author: CHEE CHUUN MUN
 * Module: Module 2 - Event Planning and Approval
 */

// Date and time rules for the event form. Values use the local "YYYY-MM-DDTHH:mm" format,
// which sorts correctly as plain text, so comparisons below are string comparisons.

export const SLOT_MINUTES = 30
// Setup start and session start cannot be earlier than this time of day.
export const EARLIEST_START_TIME = '05:00'

const pad = (n) => String(n).padStart(2, '0')

export function toKey(value) {
  return value ? String(value).slice(0, 16) : ''
}

export function dateToKey(date) {
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}T${pad(date.getHours())}:${pad(date.getMinutes())}`
}

export function nowKey(now = new Date()) {
  return dateToKey(now)
}

export function shiftKey(key, minutes) {
  const k = toKey(key)
  if (!k) return ''
  const [datePart, timePart] = k.split('T')
  const [y, m, d] = datePart.split('-').map(Number)
  const [hh, mm] = timePart.split(':').map(Number)
  return dateToKey(new Date(y, m - 1, d, hh, mm + minutes))
}

const latestKey = (...keys) => keys.filter(Boolean).sort().slice(-1)[0] || ''
const earliestKey = (...keys) => keys.filter(Boolean).sort()[0] || ''

// A session counts as saved when the backend would store it (same rule as the API).
export function savedSessions(sessions) {
  return sessions
    .map((s, index) => ({ ...s, index }))
    .filter((s) => s.session_title.trim() || s.start_datetime || s.end_datetime || s.notes.trim())
}

// Min/max allowed for each date input, keyed the same way as the server's error fields.
export function scheduleBounds(form, sessions, now = nowKey()) {
  const saved = savedSessions(sessions)
  const firstStart = earliestKey(...saved.map((s) => toKey(s.start_datetime)))
  const lastEnd = latestKey(...saved.map((s) => toKey(s.end_datetime)))
  const setup = toKey(form.setup_start_datetime)
  const teardown = toKey(form.teardown_end_datetime)

  const bounds = {
    setup_start_datetime: { min: now, max: firstStart },
    teardown_end_datetime: { min: latestKey(now, lastEnd, setup ? shiftKey(setup, SLOT_MINUTES) : ''), max: '' },
    registration_deadline: { min: now, max: firstStart ? shiftKey(firstStart, -SLOT_MINUTES) : '' },
  }

  sessions.forEach((s, i) => {
    const start = toKey(s.start_datetime)
    const end = toKey(s.end_datetime)
    bounds[`schedules.${i}.start_datetime`] = {
      min: latestKey(now, setup),
      max: earliestKey(end ? shiftKey(end, -SLOT_MINUTES) : '', teardown),
    }
    bounds[`schedules.${i}.end_datetime`] = {
      min: latestKey(now, setup, start ? shiftKey(start, SLOT_MINUTES) : ''),
      max: teardown,
    }
  })
  return bounds
}

// Returns { fieldKey: message }. Required-field rules only apply when `submit` is true,
// except setup/teardown, which are required whenever any session is saved.
export function validateSchedule(form, sessions, { submit = false, now = nowKey() } = {}) {
  const errors = {}
  const add = (key, message) => {
    if (!errors[key]) errors[key] = message
  }

  const saved = savedSessions(sessions)
  const setup = toKey(form.setup_start_datetime)
  const teardown = toKey(form.teardown_end_datetime)
  const deadline = form.requires_registration ? toKey(form.registration_deadline) : ''
  const firstStart = earliestKey(...saved.map((s) => toKey(s.start_datetime)))
  const lastEnd = latestKey(...saved.map((s) => toKey(s.end_datetime)))

  const dated = {
    setup_start_datetime: setup,
    teardown_end_datetime: teardown,
    registration_deadline: deadline,
  }
  saved.forEach((s) => {
    dated[`schedules.${s.index}.start_datetime`] = toKey(s.start_datetime)
    dated[`schedules.${s.index}.end_datetime`] = toKey(s.end_datetime)
  })
  Object.entries(dated).forEach(([key, value]) => {
    if (value && value < now) add(key, 'This date and time has already passed.')
  })

  if (setup && firstStart && setup > firstStart) {
    add('setup_start_datetime', 'Setup start must be on or before the first session start.')
  }
  if (teardown && lastEnd && teardown < lastEnd) {
    add('teardown_end_datetime', 'Teardown end must be on or after the last session end.')
  }
  if (setup && setup.slice(11, 16) < EARLIEST_START_TIME) {
    add('setup_start_datetime', 'Setup start cannot be earlier than 5:00 AM.')
  }
  if (setup && teardown && teardown <= setup) {
    add('teardown_end_datetime', 'Teardown end must be after setup start.')
  }
  if (deadline && firstStart && deadline >= firstStart) {
    add('registration_deadline', 'Registration deadline must be before the first session starts.')
  }

  saved.forEach((s) => {
    const start = toKey(s.start_datetime)
    const end = toKey(s.end_datetime)
    if (start && end && end <= start) {
      add(`schedules.${s.index}.end_datetime`, 'End must be after the start time.')
    }
    if (start && start.slice(11, 16) < EARLIEST_START_TIME) {
      add(`schedules.${s.index}.start_datetime`, 'Session cannot start earlier than 5:00 AM.')
    }
    if (setup && start && start < setup) {
      add(`schedules.${s.index}.start_datetime`, 'Session must start on or after setup start.')
    }
    if (teardown && end && end > teardown) {
      add(`schedules.${s.index}.end_datetime`, 'Session must end on or before teardown end.')
    }
  })

  if (saved.length > 0) {
    if (!setup) add('setup_start_datetime', 'Setup start is required.')
    if (!teardown) add('teardown_end_datetime', 'Teardown end is required.')
  }

  if (submit) {
    if (!form.category_id) add('category_id', 'Select a category to submit.')
    if (!form.title.trim()) add('title', 'Enter a title to submit.')
    if (form.description.trim().length < 20) add('description', 'Description must be at least 20 characters to submit.')
    if (saved.length === 0) add('schedules', 'Add at least one session to submit.')
    saved.forEach((s) => {
      if (!s.session_title.trim()) add(`schedules.${s.index}.session_title`, 'Enter a session title.')
      if (!s.start_datetime) add(`schedules.${s.index}.start_datetime`, 'Start is required.')
      if (!s.end_datetime) add(`schedules.${s.index}.end_datetime`, 'End is required.')
    })
  }

  return errors
}
