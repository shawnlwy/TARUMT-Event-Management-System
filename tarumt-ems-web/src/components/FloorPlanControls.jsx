/**
 * Author: LIM WEI YANG
 * Module: Module 3 - Venue & Floorplan Management
 */

export function FloorPlanTypeSelect({ value, onChange, disabled }) {
  return (
    <label>Floor Plan Type
      <select value={value ?? ''} disabled={disabled} onChange={(event) => onChange(event.target.value || null)}>
        <option value="">No Floor Plan</option>
        <option value="drawn">Draw Floor Plan</option>
        <option value="upload">Upload Floor Plan</option>
      </select>
    </label>
  )
}

export function FloorPlanImagePicker({ fileName, placeholder = 'No file chosen', onChoose, disabled }) {
  return (
    <label className="venue-file-picker">
      <input className="visually-hidden" type="file" aria-label="Choose floor plan image" accept="image/png,image/jpeg,image/webp"
        disabled={disabled} onChange={(event) => {
          const file = event.target.files[0]
          if (file) onChoose(file)
          event.target.value = ''
        }} />
      <span className="venue-file-button" aria-hidden="true"><i className="bi bi-upload" /> Choose File</span>
      <span className="venue-file-name" title={fileName} aria-live="polite">{fileName ?? placeholder}</span>
    </label>
  )
}
