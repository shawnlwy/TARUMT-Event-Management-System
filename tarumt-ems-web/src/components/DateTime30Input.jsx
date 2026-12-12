const TIME_SLOTS_30 = Array.from({ length: 48 }, (_, i) => {
  const hour24 = Math.floor(i / 2)
  const min = i % 2 === 0 ? '00' : '30'
  const value = `${String(hour24).padStart(2, '0')}:${min}`
  const period = hour24 >= 12 ? 'PM' : 'AM'
  const hour12 = hour24 % 12 === 0 ? 12 : hour24 % 12
  return { value, label: `${hour12}:${min} ${period}` }
})

export default function DateTime30Input({ value, onChange }) {
  const [datePart = '', timePart = ''] = (value || '').split('T')
  const normalizedTime = timePart ? timePart.slice(0, 5) : ''

  const handleDateChange = (newDate) => {
    if (!newDate) {
      onChange('')
      return
    }
    onChange(`${newDate}T${normalizedTime || '09:00'}`)
  }

  const handleTimeChange = (newTime) => {
    if (!newTime) {
      onChange('')
      return
    }
    const d = datePart || new Date().toISOString().slice(0, 10)
    onChange(`${d}T${newTime}`)
  }

  return (
    <div style={{ display: 'flex', gap: '0.35rem', alignItems: 'center' }}>
      <input
        type="date"
        value={datePart}
        onChange={(e) => handleDateChange(e.target.value)}
        style={{ flex: '1.2 1 0' }}
      />
      <select
        value={normalizedTime}
        onChange={(e) => handleTimeChange(e.target.value)}
        style={{ flex: '1 1 0' }}
      >
        <option value="">--:--</option>
        {TIME_SLOTS_30.map((slot) => (
          <option key={slot.value} value={slot.value}>
            {slot.label}
          </option>
        ))}
      </select>
    </div>
  )
}
