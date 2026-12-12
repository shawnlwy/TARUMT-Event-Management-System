export const bookingSlotMinutes = 30
export const bookingTimes = Array.from({ length: 27 }, (_, index) => 8 * 60 + index * bookingSlotMinutes)

export function clockLabel(minutes) {
  const hour = Math.floor(minutes / 60)
  return (hour % 12 || 12) + ':' + String(minutes % 60).padStart(2, '0') + (hour < 12 ? ' AM' : ' PM')
}

export function bookingTimeValue(minutes) {
  return String(Math.floor(minutes / 60)).padStart(2, '0') + ':' + String(minutes % 60).padStart(2, '0')
}
