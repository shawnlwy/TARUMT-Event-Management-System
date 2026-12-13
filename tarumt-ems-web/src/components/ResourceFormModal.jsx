/**
 * Author: CHEE CHUUN MUN
 * Module: Module 2 - Event Planning and Approval
 */

import { useState } from 'react'
import api, { getErrorMessage } from '../api/client'
import { useUi } from '../context/useUi'
import '../styles/resource-flow.css'

const STATUS_OPTIONS = [
  ['available', 'Available'],
  ['maintenance', 'Maintenance'],
  ['retired', 'Retired'],
]

// Create or edit a resource. `resource` is null when creating.
export default function ResourceFormModal({ resource, categories, onClose, onSaved }) {
  const { notify } = useUi()
  const isEdit = Boolean(resource)
  const hasExisting = resource?.category && categories.includes(resource.category)
  const [form, setForm] = useState({
    name: resource?.name ?? '',
    existingCategory: hasExisting ? resource.category : '',
    addNewCategory: Boolean(resource?.category) && !hasExisting,
    newCategory: resource?.category && !hasExisting ? resource.category : '',
    total_quantity: resource?.total_quantity ?? 1,
    status: resource?.status ?? 'available',
  })
  const [errors, setErrors] = useState({})
  const [saving, setSaving] = useState(false)

  const set = (patch) => setForm((current) => ({ ...current, ...patch }))

  const validate = () => {
    const next = {}
    const name = form.name.trim()
    const category = form.addNewCategory ? form.newCategory.trim() : form.existingCategory
    const quantity = Number(form.total_quantity)
    if (!name) next.name = 'Enter a resource name.'
    else if (name.length > 120) next.name = 'Resource name must be 120 characters or fewer.'
    if (form.addNewCategory && !category) next.newCategory = 'Enter the new category name.'
    else if (category.length > 80) next.newCategory = 'Category must be 80 characters or fewer.'
    if (!Number.isInteger(quantity) || quantity < (isEdit ? 0 : 1)) {
      next.total_quantity = isEdit ? 'Quantity must be a whole number, 0 or more.' : 'Quantity must be a whole number of at least 1.'
    }
    return { next, name, category: category || null, quantity }
  }

  const submit = async (event) => {
    event.preventDefault()
    if (saving) return
    const { next, name, category, quantity } = validate()
    setErrors(next)
    if (Object.keys(next).length) return

    setSaving(true)
    const payload = { name, category, total_quantity: quantity, status: form.status }
    try {
      const { data } = isEdit
        ? await api.put(`/admin/resources/${resource.id}`, payload)
        : await api.post('/admin/resources', payload)
      notify(isEdit ? 'Resource updated.' : 'Resource created.')
      onSaved(data.resource, isEdit)
    } catch (error) {
      setErrors({ form: getErrorMessage(error, 'Could not save the resource.') })
    } finally {
      setSaving(false)
    }
  }

  const fieldError = (key) => errors[key] && <span className="field-error" role="alert">{errors[key]}</span>

  return (
    <div className="event-planning organizer-planning">
      <div className="modal-backdrop" onClick={onClose}>
        <div className="modal" role="dialog" aria-modal="true" aria-label={isEdit ? 'Edit resource' : 'Add resource'} onClick={(e) => e.stopPropagation()}>
          <form onSubmit={submit} noValidate>
            <div className="modal-header">
              <div>
                <h3>{isEdit ? 'Edit Resource' : 'Add Resource'}</h3>
                <div className="muted">{isEdit ? 'Changing the total affects future availability.' : 'Create a resource that organizers can request.'}</div>
              </div>
              <button type="button" className="btn btn-ghost btn-sm" onClick={onClose} aria-label="Close">✕</button>
            </div>

            <div className="modal-body">
              {errors.form && <div className="alert alert-error" role="alert">{errors.form}</div>}

              <div className="form-group">
                <label htmlFor="resource-name-input">Resource name</label>
                <input
                  id="resource-name-input"
                  value={form.name}
                  maxLength={120}
                  autoFocus
                  aria-invalid={Boolean(errors.name)}
                  onChange={(e) => set({ name: e.target.value })}
                />
                {fieldError('name')}
              </div>

              <div className="form-group">
                <label htmlFor="resource-category-select">Category</label>
                {form.addNewCategory ? (
                  <input
                    id="resource-category-select"
                    placeholder="Type a new category"
                    value={form.newCategory}
                    maxLength={80}
                    aria-invalid={Boolean(errors.newCategory)}
                    onChange={(e) => set({ newCategory: e.target.value })}
                  />
                ) : (
                  <select
                    id="resource-category-select"
                    value={form.existingCategory}
                    onChange={(e) => set({ existingCategory: e.target.value })}
                  >
                    <option value="">No category</option>
                    {categories.map((category) => <option key={category} value={category}>{category}</option>)}
                  </select>
                )}
                <label className="resource-inline-row" style={{ marginTop: '0.4rem', fontWeight: 'normal' }}>
                  <input
                    type="checkbox"
                    checked={form.addNewCategory}
                    onChange={(e) => set({ addNewCategory: e.target.checked, newCategory: '' })}
                  />
                  Add new category
                </label>
                {fieldError('newCategory')}
              </div>

              <div className="form-row">
                <div className="form-group">
                  <label htmlFor="resource-total-input">Total quantity</label>
                  <input
                    id="resource-total-input"
                    type="number"
                    min={isEdit ? 0 : 1}
                    step="1"
                    value={form.total_quantity}
                    aria-invalid={Boolean(errors.total_quantity)}
                    onChange={(e) => set({ total_quantity: e.target.value })}
                  />
                  {fieldError('total_quantity')}
                </div>
                <div className="form-group">
                  <label htmlFor="resource-status-select">Status</label>
                  <select id="resource-status-select" value={form.status} onChange={(e) => set({ status: e.target.value })}>
                    {STATUS_OPTIONS.map(([value, label]) => <option key={value} value={value}>{label}</option>)}
                  </select>
                </div>
              </div>
            </div>

            <div className="modal-footer">
              <button type="button" className="btn btn-secondary" onClick={onClose} disabled={saving}>Cancel</button>
              <button type="submit" className="btn btn-primary" disabled={saving}>
                {saving ? 'Saving…' : isEdit ? 'Save changes' : 'Add resource'}
              </button>
            </div>
          </form>
        </div>
      </div>
    </div>
  )
}
