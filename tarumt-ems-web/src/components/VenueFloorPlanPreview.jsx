/**
 * Author: LIM WEI YANG
 * Module: Module 3 - Venue & Floorplan Management
 */

import { useEffect, useState } from 'react'
import axios from '../api/client'

function previewImage({ plan, floor_plan_image: uploaded, floor_plan_type: type }) {
  if (type === 'drawn') return plan?.preview_png
  if (type === 'upload') return uploaded
  return null
}

function imageExtension(image) {
  if (image.startsWith('data:image/jpeg;')) return 'jpg'
  if (image.startsWith('data:image/webp;')) return 'webp'
  return 'png'
}

export default function VenueFloorPlanPreview({ venueId, venueCode, organizer = false }) {
  const [response, setResponse] = useState(null)

  useEffect(() => {
    const controller = new AbortController()
    const path = organizer ? '/api/organizer/venues/' : '/api/venues/'
    axios.get(path + venueId + '/floor-plan', { signal: controller.signal })
      .then(({ data }) => setResponse({ image: organizer ? data.image : previewImage(data) }))
      .catch(() => {
        if (!controller.signal.aborted) setResponse({ error: true })
      })
    return () => controller.abort()
  }, [venueId, organizer])

  const image = response?.image

  return (
    <section className="create-panel floor-plan-view" aria-labelledby="floor-plan-view-title">
      <h2 id="floor-plan-view-title">Floor Plan</h2>
      {image ? (
        <>
          <img className="floor-plan-view-image" src={image} alt="Venue floor plan" />
          <div className={organizer ? 'floor-plan-view-actions organizer-floor-plan-download' : 'floor-plan-view-actions'}>
            <a className="floor-plan-download" href={image} download={`${venueCode ?? 'venue'}-floor-plan.${imageExtension(image)}`}>
              <i className="bi bi-download" aria-hidden="true" /> Download Floor Plan Image
            </a>
          </div>
        </>
      ) : (
        <div className="floor-plan-view-empty">
          {response?.error ? <p role="alert">Could not load the floor plan.</p>
            : <p role="status">{response ? 'No Floor Plan' : 'Loading floor plan…'}</p>}
        </div>
      )}
    </section>
  )
}
