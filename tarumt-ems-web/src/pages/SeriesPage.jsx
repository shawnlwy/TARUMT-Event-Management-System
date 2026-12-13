import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import api, { getErrorMessage } from '../api/client'
import PageHeader from '../components/PageHeader'
import StatusBadge from '../components/StatusBadge'
import { useAuth } from '../context/useAuth'
import { useUi } from '../context/useUi'

export default function SeriesPage({ notify }) {
  const { user } = useAuth()
  const { confirm } = useUi()
  const [series, setSeries] = useState(null)
  const [reload, setReload] = useState(0)
  const [busy, setBusy] = useState(false)
  const [loadFailed, setLoadFailed] = useState(false)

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
                <details className="organizer-series-tools">
                  <summary>Manage Series</summary>
                  <div className="organizer-series-forms">
                    <form onSubmit={(event) => {
                      event.preventDefault()
                      const form = event.currentTarget
                      const data = new FormData(form)
                      save('post', '/series/' + item.id + '/co-organizers', { user_id: Number(data.get('user')) }, 'Co-organizer pass granted.', form)
                    }}>
                      <label>Co-Organizer User ID<input name="user" type="number" min="1" required /></label>
                      <button type="submit" disabled={busy}>Grant Pass</button>
                    </form>
                    <form onSubmit={async (event) => {
                      event.preventDefault()
                      const form = event.currentTarget
                      const id = Number(new FormData(form).get('owner'))
                      if (await confirm({ title: 'Transfer Ownership',
                        message: 'Transfer ' + item.name + ' to Organizer #' + id + '?', confirmLabel: 'Transfer Ownership' })) {
                        await save('patch', '/series/' + item.id + '/transfer', { new_owner_id: id }, 'Series ownership transferred.', form)
                      }
                    }}>
                      <label>New Owner User ID<input name="owner" type="number" min="1" required /></label>
                      <button type="submit" disabled={busy}>Transfer Ownership</button>
                    </form>
                    <form onSubmit={(event) => {
                      event.preventDefault()
                      const form = event.currentTarget
                      const data = new FormData(form)
                      save('post', '/series/' + item.id + '/attach-event', {
                        event_id: Number(data.get('event_id')), edition_label: String(data.get('edition')).trim() || null,
                      }, 'Past event attached to series.', form)
                    }}>
                      <label>Past Event ID<input name="event_id" type="number" min="1" required /></label>
                      <label>Edition Label <small className="optional">(optional)</small><input name="edition" maxLength="255" /></label>
                      <button type="submit" disabled={busy}>Attach Event</button>
                    </form>
                  </div>
                </details>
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
    </main>
  )
}
