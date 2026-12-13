/**
 * Author: LIM WEI YANG
 * Module: Module 3 - Venue & Floorplan Management
 */

import { useId, useRef } from 'react'
import '../styles/campus-map.css'

export default function CampusMapButton({ venueName } = {}) {
  const mapDialog = useRef(null)
  const titleId = useId()

  return <>
    <button type="button" className={venueName ? 'campus-map-link' : undefined}
      aria-haspopup="dialog" onClick={() => mapDialog.current.showModal()}>
      {venueName ?? <><i className="bi bi-map me-1" aria-hidden="true" /> Campus Map</>}
      {venueName && <i className="bi bi-map" aria-hidden="true" />}
    </button>
    <dialog className="campus-map-dialog" ref={mapDialog} aria-labelledby={titleId}>
      <header>
        <div>
          <h2 id={titleId}>Campus Map</h2>
          {venueName && <p>{venueName}</p>}
        </div>
        <button className="btn btn-outline-light btn-sm" type="button" onClick={() => mapDialog.current.close()} autoFocus>Close</button>
      </header>
      <img src="/tarumt-campus-map.png" alt="TARUMT Kuala Lumpur Main Campus map showing the East and West campus buildings" />
    </dialog>
  </>
}
