/**
 * Module 4 - Event Registration & Attendance Management
 * Author:   Wee Jun Ze
 * Function: 2.1 Event Browsing & Registration
 * Purpose:  Generated cover image for an event (icon by category).
 */

import { useState } from 'react'
import { API_BASE } from '../api/client'

// Category → icon for the generated cover. Anything else gets a ticket.
const CATEGORY_ICONS = {
  workshop: 'bi-tools',
  talk: 'bi-mic',
  seminar: 'bi-easel',
  competition: 'bi-trophy',
  sports: 'bi-dribbble',
  social: 'bi-people',
  career: 'bi-briefcase',
}

/**
 * Where a banner can come from: a path on the API (demo art, or an upload
 * stored there) or a full http(s) URL. Anything else — a javascript: or
 * data: URL typed into Module 2's form — is ignored, not rendered.
 */
function resolve(url) {
  if (!url || typeof url !== 'string') return null
  if (url.startsWith('/')) return `${API_BASE}${url}`
  if (/^https?:\/\//i.test(url)) return url
  return null
}

/**
 * An event's cover image. Uses the organiser's banner when there is one;
 * otherwise (or if it fails to load) a generated cover in the app's own
 * palette with the event's category, so a list never has holes in it and
 * every event still looks like itself.
 *
 * Decorative here (alt=""): the event's title is always printed beside it.
 */
export default function EventCover({ event, variant = 'thumb' }) {
  const [failedSources, setFailedSources] = useState([])
  const uploaded = (event.banner_images ?? [])
    .map((image) => image.image_data)
    .filter((source) => typeof source === 'string' && /^data:image\/(jpeg|png|webp);base64,/i.test(source))
  const src = [...uploaded, resolve(event.banner_url)]
    .find((source) => source && !failedSources.includes(source))
  const category = event.category?.name ?? 'Event'
  const icon = CATEGORY_ICONS[category.toLowerCase()] ?? 'bi-ticket-perforated'
  const tone = (event.id ?? 0) % 3

  return (
    <div className={`event-cover event-cover-${variant}`}>
      {src ? (
        <img src={src} alt="" loading="lazy" onError={() => setFailedSources((current) => [...current, src])} />
      ) : (
        <div className={`event-cover-generated tone-${tone}`} aria-hidden="true">
          <i className={`bi ${icon}`} />
          {variant !== 'thumb' && <span>{category}</span>}
        </div>
      )}
    </div>
  )
}
