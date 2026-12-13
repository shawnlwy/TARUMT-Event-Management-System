/**
 * Author: CHEE CHUUN MUN
 * Module: Module 2 - Event Planning and Approval
 */

import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import api, { getErrorMessage } from '../api/client'
import PageHeader from '../components/PageHeader'
import StatusBadge from '../components/StatusBadge'
import { useAuth } from '../context/useAuth'
import SeriesManageModal from '../components/SeriesManageModal'
import { useUi } from '../context/useUi'

export default function SeriesPage({ notify }) {
  const { user } = useAuth()
  const { confirm } = useUi()
  const [series, setSeries] = useState(null)
  const [reload, setReload] = useState(0)
  const [busy, setBusy] = useState(false)
  const [loadFailed, setLoadFailed] = useState(false)
  const [managing, setManaging] = useState(null)

  useEffect(() => {
    const controller = new AbortController()
    api.get('/series', { signal: controller.signal })
      .then(({ data }) => {
        setSeries(data.data || [])
        setLoadFailed(false)
      })
      .catch((error) => {
        if (!controller.signal.aborted) {
          setLoadFailed(true)
          notify(getErrorMessage(error, 'Could not load event series.'), 'error')
        }
      })
    return () => controller.abort()
  }, [notify, reload])

  async function save(method, url, data, message, form) {
    if (busy) return
    setBusy(true)
    try {
      await api[method](url, data)
      form?.reset()
      setReload((value) => value + 1)
      notify(message)
    } catch (error) {
      notify(getErrorMessage(error, 'Could not update the event series.'), 'error')
    } finally {
      setBusy(false)
    }
  }

  const owned = series?.filter((item) => item.owner_id === user?.id) ?? []
  const assigned = series?.filter((item) => item.owner_id !== user?.id) ?? []

  return (
    <main className="venue-module organizer-series">
      <PageHeader title="Event Series" subtitle="Manage editions, co-organizers, and ownership."
        actions={<Link className="venue-overview-link" to="/organizer/events">Back to My Events</Link>} />

      {loadFailed ? <p className="list-message">Event series could not be loaded.</p>
        : !series ? <p className="list-message" role="status">Loading series…</p>
        : <>
          <section aria-labelledby="owned-series-title">
            <h2 id="owned-series-title">My Series</h2>
            {owned.length === 0 && <p className="list-message">No series yet. You can create one when proposing an event.</p>}
            {owned.map((item) => (
              <article key={item.id} className="directory organizer-series-card">
                <div className="organizer-series-summary">
                  <div>
                    <h3>{item.name}</h3>
                    {item.description && <p>{item.description}</p>}
                  </div>
                  <div className="d-flex flex-wrap gap-2 align-items-center">
                    <small>{item.events_count} {item.events_count === 1 ? 'edition' : 'editions'}</small>
                    <StatusBadge status={item.status} />
                  </div>
                </div>
                {item.co_organizers?.length > 0 && (
                  <div className="organizer-series-people">
                    <strong>Co-Organizers</strong>
                    <ul>{item.co_organizers.map((person) => <li key={person.id}>
                      {person.full_name} <small>#{person.id}</small>
                      <button type="button" className="danger" disabled={busy} aria-label={'Revoke access for ' + person.full_name}
                        title="Revoke Access" onClick={async () => {
                          if (await confirm({ title: 'Revoke Co-Organizer Access',
                            message: 'Remove ' + person.full_name + ' from ' + item.name + '?', confirmLabel: 'Revoke Access', danger: true })) {
                            await save('delete', '/series/' + item.id + '/co-organizers/' + person.id, undefined, 'Co-organizer access revoked.')
                          }
                        }}><i className="bi bi-x-lg" aria-hidden="true" /></button>
                    </li>)}</ul>
                  </div>
                )}
                <button type="button" className="btn btn-sm btn-outline-light mt-2" onClick={() => setManaging(item.id)}>
                  Manage series
                </button>
              </article>
            ))}
          </section>
          <section aria-labelledby="assigned-series-title">
            <h2 id="assigned-series-title">Series Assigned to Me</h2>
            {assigned.length === 0 && <p className="list-message">No co-organizer passes are assigned to you.</p>}
            {assigned.map((item) => <article key={item.id} className="directory organizer-series-card">
              <div className="organizer-series-summary">
                <div><h3>{item.name}</h3><p>Owner: {item.owner?.full_name ?? '—'}</p></div>
                <div className="d-flex flex-wrap gap-2 align-items-center">
                  <small>{item.events_count} {item.events_count === 1 ? 'edition' : 'editions'}</small>
                  <StatusBadge status={item.status} />
                </div>
              </div>
            </article>)}
          </section>
        </>}
      {managing && series && (() => {
        const current = series.find((item) => item.id === managing)
        return current ? (
          <SeriesManageModal
            series={current}
            notify={notify}
            onClose={() => setManaging(null)}
            onChanged={async () => setReload((value) => value + 1)}
          />
        ) : null
      })()}
    </main>
  )
}
