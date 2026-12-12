import { useId, useRef } from 'react'

export default function CampusMapButton() {
  const mapDialog = useRef(null)
  const titleId = useId()

  return <>
    <button type="button" onClick={() => mapDialog.current.showModal()}>
      <i className="bi bi-map me-1" aria-hidden="true" /> Campus Map
    </button>
    <dialog className="venue-overview-map" ref={mapDialog} aria-labelledby={titleId}>
      <header>
        <h2 id={titleId}>Campus Map</h2>
        <button type="button" onClick={() => mapDialog.current.close()} autoFocus>Close</button>
      </header>
      <img src="/tarumt-campus-map.png" alt="TARUMT Kuala Lumpur Main Campus map showing the East and West campus buildings" />
    </dialog>
  </>
}
