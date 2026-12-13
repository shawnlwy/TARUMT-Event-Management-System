/**
 * Contributors: CHEE CHUUN MUN
 */

import { useEffect, useRef, useState } from 'react'

// Type-to-search picker. `search(term)` returns a promise of matching options;
// the chosen option is passed to `onPick` and the search box clears.
export default function SearchPicker({
  id, label, placeholder, search, optionLabel, optionDetail, onPick, minLength = 2, emptyText = 'No matches found.',
}) {
  const [query, setQuery] = useState('')
  const [results, setResults] = useState([])
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')
  const timer = useRef(null)
  const latest = useRef(0) // ignores replies to searches that were overtaken by a newer one

  useEffect(() => () => clearTimeout(timer.current), [])

  const run = (term) => {
    const ticket = ++latest.current
    setLoading(true)
    setError('')
    search(term)
      .then((items) => {
        if (ticket === latest.current) setResults(items)
      })
      .catch(() => {
        if (ticket === latest.current) {
          setResults([])
          setError('Search failed. Try again.')
        }
      })
      .finally(() => {
        if (ticket === latest.current) setLoading(false)
      })
  }

  const handleChange = (value) => {
    setQuery(value)
    clearTimeout(timer.current)
    const term = value.trim()
    if (term.length < minLength) {
      latest.current++
      setResults([])
      setLoading(false)
      setError('')
      return
    }
    timer.current = setTimeout(() => run(term), 300)
  }

  const pick = (item) => {
    onPick(item)
    latest.current++
    setQuery('')
    setResults([])
    setLoading(false)
  }

  const showHint = query.trim().length > 0 && query.trim().length < minLength

  return (
    <div className="search-picker">
      <label htmlFor={id} className="small fw-semibold d-block mb-1">{label}</label>
      <input
        id={id}
        type="search"
        className="form-control"
        autoComplete="off"
        placeholder={placeholder}
        value={query}
        onChange={(e) => handleChange(e.target.value)}
      />
      {showHint && <p className="muted small mt-1 mb-0">Type at least {minLength} characters.</p>}
      {error && <p className="text-danger small mt-1 mb-0" role="alert">{error}</p>}
      {loading && <p className="muted small mt-1 mb-0" role="status">Searching…</p>}
      {!loading && query.trim().length >= minLength && results.length === 0 && !error && (
        <p className="muted small mt-1 mb-0">{emptyText}</p>
      )}
      {results.length > 0 && (
        <ul className="list-unstyled search-picker-results mt-1 mb-0" aria-label={`${label} results`}>
          {results.map((item) => (
            <li key={item.id}>
              <button type="button" className="search-picker-option" onClick={() => pick(item)}>
                <span className="fw-semibold">{optionLabel(item)}</span>
                {optionDetail && <small className="muted d-block">{optionDetail(item)}</small>}
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}
