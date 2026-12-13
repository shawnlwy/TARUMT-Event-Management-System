/**
 * Author: CHEE CHUUN MUN
 * Module: Module 2 - Event Planning and Approval
 */

import { nowKey, toKey } from '../lib/eventScheduleRules'

const TIME_SLOTS_30 = Array.from({ length: 48 }, (_, i) => {
  const hour24 = Math.floor(i / 2)
  const min = i % 2 === 0 ? '00' : '30'
  const value = `${String(hour24).padStart(2, '0')}:${min}`
  const period = hour24 >= 12 ? 'PM' : 'AM'
  const hour12 = hour24 % 12 === 0 ? 12 : hour24 % 12
  return { value, label: `${hour12}:${min} ${period}` }
})

/**
 * Date + 30-minute time picker.
 * `min` and `max` ("YYYY-MM-DDTHH:mm") limit what can be picked: dates outside the range
 * cannot be selected and time slots outside it are disabled. `earliestTime` ("HH:mm") disables
 * every slot before that time of day on any date.
 */
export default function DateTime30Input({ value, onChange, min = '', max = '', invalid = false, earliestTime = '' }) {
  const [datePart = '', timePart = ''] = (value || '').split('T')
  const normalizedTime = timePart ? timePart.slice(0, 5) : ''

  const minKey = toKey(min)
  const maxKey = toKey(max)
  const minDate = minKey.slice(0, 10)
  const maxDate = maxKey.slice(0, 10)

  const inRange = (candidate) => (!minKey || candidate >= minKey) && (!maxKey || candidate <= maxKey)
  const slotAllowed = (date, time) => inRange(`${date}T${time}`) && (!earliestTime || time >= earliestTime)
  const firstAllowedSlot = (date) => TIME_SLOTS_30.find((slot) => slotAllowed(date, slot.value))?.value || ''
  const baseDate = datePart || minDate || nowKey().slice(0, 10)

  const handleDateChange = (newDate) => {
    if (!newDate) {
      onChange('')
      return
    }
    if ((minDate && newDate < minDate) || (maxDate && newDate > maxDate)) return

    const preferred = normalizedTime || '09:00'
    const time = slotAllowed(newDate, preferred) ? preferred : firstAllowedSlot(newDate)
    if (!time) return
    onChange(`${newDate}T${time}`)
  }

  const handleTimeChange = (newTime) => {
    if (!newTime) {
      onChange('')
      return
    }
    if (!slotAllowed(baseDate, newTime)) return
    onChange(`${baseDate}T${newTime}`)
  }

  const ariaInvalid = invalid || undefined

  return (
    <div style={{ display: 'flex', gap: '0.35rem', alignItems: 'center' }}>
      <input
        type="date"
        value={datePart}
        min={minDate || undefined}
        max={maxDate || undefined}
        aria-invalid={ariaInvalid}
        onChange={(e) => handleDateChange(e.target.value)}
        style={{ flex: '1.2 1 0' }}
      />
      <select
        value={normalizedTime}
        aria-invalid={ariaInvalid}
        onChange={(e) => handleTimeChange(e.target.value)}
        style={{ flex: '1 1 0' }}
      >
        <option value="">--:--</option>
        {TIME_SLOTS_30.map((slot) => (
          <option key={slot.value} value={slot.value} disabled={!slotAllowed(baseDate, slot.value)}>
            {slot.label}
          </option>
        ))}
      </select>
    </div>
  )
}
