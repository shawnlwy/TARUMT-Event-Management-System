/**
 * Author: LIM WEI YANG
 * Module: Module 3 - Venue & Floorplan Management
 */

// Booking day runs from 5:00 AM to midnight. 24 * 60 (midnight) is the end of the day only;
// as a start it is not allowed, and as an end it means 00:00 on the next day.
export const bookingSlotMinutes = 30
const firstBookingMinutes = 5 * 60
const midnightMinutes = 24 * 60
export const bookingTimes = Array.from(
  { length: (midnightMinutes - firstBookingMinutes) / bookingSlotMinutes + 1 },
  (_, index) => firstBookingMinutes + index * bookingSlotMinutes,
)

export function clockLabel(minutes) {
  const hour = Math.floor(minutes / 60) % 24
  return (hour % 12 || 12) + ':' + String(minutes % 60).padStart(2, '0') + (hour < 12 ? ' AM' : ' PM')
}

export function bookingTimeValue(minutes) {
  const day = minutes % midnightMinutes
  return String(Math.floor(day / 60)).padStart(2, '0') + ':' + String(day % 60).padStart(2, '0')
}

// "HH:mm" -> minutes. For an end time, 00:00 means midnight at the end of the day.
export function minutesFromValue(value, { isEnd = false } = {}) {
  const [hours, minutes] = String(value ?? '').split(':').map(Number)
  if (!Number.isFinite(hours) || !Number.isFinite(minutes)) return null
  const total = hours * 60 + minutes
  return isEnd && total === 0 ? midnightMinutes : total
}

// Combines a date with a booking time. Midnight as an end time falls on the next day.
export function bookingDateTime(date, minutes) {
  const day = new Date(`${date}T00:00:00Z`)
  if (minutes >= midnightMinutes) day.setUTCDate(day.getUTCDate() + 1)
  return day.toISOString().slice(0, 10) + 'T' + bookingTimeValue(minutes)
}
