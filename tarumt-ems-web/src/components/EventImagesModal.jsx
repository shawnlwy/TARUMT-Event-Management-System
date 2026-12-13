/**
 * Author: CHEE CHUUN MUN
 * Module: Module 2 - Event Planning and Approval
 */

import { useCallback, useEffect, useState } from 'react'
import api, { getErrorMessage } from '../api/client'
import { readImageFilesAsBase64 } from '../api/imageUtils'

export default function EventImagesModal({ event, onClose, onUpdated, notify }) {
  const canManageBanners = ['draft', 'revision_requested', 'approved'].includes(event.status)
  const canManageGallery = ['published', 'completed'].includes(event.status)

  const [type, setType] = useState(canManageGallery ? 'gallery' : 'banner')
  const [banners, setBanners] = useState(event.banner_images || [])
  const [gallery, setGallery] = useState(event.gallery_images || [])
  const [pendingFiles, setPendingFiles] = useState([])
  const [uploading, setUploading] = useState(false)
  const [error, setError] = useState('')

  const refreshImages = useCallback(async () => {
    try {
      const { data } = await api.get(`/events/${event.id}`)
      setBanners(data.event?.banner_images || [])
      setGallery(data.event?.gallery_images || [])
    } catch (err) {
      setError(getErrorMessage(err, 'Failed to refresh images.'))
    }
  }, [event.id])

  useEffect(() => {
    let active = true
    api
      .get(`/events/${event.id}`)
      .then(({ data }) => {
        if (!active) return
        setBanners(data.event?.banner_images || [])
        setGallery(data.event?.gallery_images || [])
      })
      .catch((err) => {
        if (active) setError(getErrorMessage(err, 'Failed to load images.'))
      })
    return () => {
      active = false
    }
  }, [event.id])

  const handleFilePick = async (e) => {
    setError('')
    try {
      const items = await readImageFilesAsBase64(e.target.files)
      setPendingFiles((prev) => [...prev, ...items].slice(0, 10))
    } catch (err) {
      setError(err.message)
    } finally {
      e.target.value = ''
    }
  }

  const handleUpload = async () => {
    if (!pendingFiles.length) return
    setError('')
    setUploading(true)
    try {
      await api.post(`/events/${event.id}/images`, {
        type,
        images: pendingFiles,
      })
      notify(type === 'banner' ? 'Banner image(s) uploaded.' : 'Event photograph(s) uploaded.')
      setPendingFiles([])
      await refreshImages()
      onUpdated()
    } catch (err) {
      setError(getErrorMessage(err, 'Failed to upload images.'))
    } finally {
      setUploading(false)
    }
  }

  const handleDelete = async (imageId) => {
    setError('')
    try {
      await api.delete(`/events/${event.id}/images/${imageId}`)
      notify('Image deleted.')
      await refreshImages()
      onUpdated()
    } catch (err) {
      setError(getErrorMessage(err, 'Failed to delete image.'))
    }
  }

  const activeList = type === 'banner' ? banners : gallery
  const canUploadActive = type === 'banner' ? canManageBanners : canManageGallery

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div className="modal modal-lg" onClick={(e) => e.stopPropagation()}>
        <div className="modal-header">
          <div>
            <h3>Images &amp; Event Photographs — {event.title}</h3>
            <div className="muted">JPEG, PNG, WebP up to 2 MB each (stored securely as validated base64).</div>
          </div>
          <button className="btn btn-ghost btn-sm" onClick={onClose}>
            ✕
          </button>
        </div>

        <div className="modal-body">
          {error && <div className="alert alert-error">{error}</div>}

          <div className="tabs" style={{ marginBottom: 0 }}>
            <button className={`tab-btn ${type === 'banner' ? 'active' : ''}`} onClick={() => setType('banner')}>
              Banner Images ({banners.length})
            </button>
            <button className={`tab-btn ${type === 'gallery' ? 'active' : ''}`} onClick={() => setType('gallery')}>
              During-Event Photographs ({gallery.length})
            </button>
          </div>

          {canUploadActive ? (
            <div className="session-box">
              <div className="form-group">
                <label>
                  {type === 'banner'
                    ? 'Upload Banner Images (at least 1 required before publishing)'
                    : 'Upload Photographs Taken During Event (visible to users after event is completed)'}
                </label>
                <input type="file" accept="image/jpeg,image/png,image/webp" multiple onChange={handleFilePick} />
              </div>

              {pendingFiles.length > 0 && (
                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(160px, 1fr))', gap: '0.65rem' }}>
                  {pendingFiles.map((item, idx) => (
                    <div key={idx} className="card" style={{ padding: '0.5rem', display: 'flex', flexDirection: 'column', gap: '0.4rem' }}>
                      <img
                        src={item.data}
                        alt="Preview"
                        style={{ width: '100%', height: 100, objectFit: 'cover', borderRadius: 6 }}
                      />
                      <input
                        placeholder="Caption (optional)"
                        value={item.caption}
                        onChange={(e) =>
                          setPendingFiles((prev) =>
                            prev.map((p, i) => (i === idx ? { ...p, caption: e.target.value } : p))
                          )
                        }
                      />
                      <button
                        type="button"
                        className="btn btn-ghost btn-sm"
                        onClick={() => setPendingFiles((prev) => prev.filter((_, i) => i !== idx))}
                      >
                        Remove
                      </button>
                    </div>
                  ))}
                </div>
              )}

              <div style={{ display: 'flex', justifyContent: 'flex-end' }}>
                <button
                  type="button"
                  className="btn btn-primary btn-sm"
                  disabled={!pendingFiles.length || uploading}
                  onClick={handleUpload}
                >
                  {uploading ? 'Uploading...' : `Upload ${pendingFiles.length || ''} Image(s)`}
                </button>
              </div>
            </div>
          ) : (
            <div className="alert alert-info">
              {type === 'banner'
                ? 'Banner images can only be modified while the event is draft, revision_requested, or approved.'
                : 'During-event photographs can be uploaded once the event is published or completed.'}
            </div>
          )}

          {activeList.length === 0 ? (
            <p className="muted">No {type === 'banner' ? 'banner images' : 'event photographs'} uploaded yet.</p>
          ) : (
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(180px, 1fr))', gap: '0.75rem' }}>
              {activeList.map((img) => (
                <div key={img.id} className="card" style={{ padding: '0.5rem', display: 'flex', flexDirection: 'column', gap: '0.4rem' }}>
                  <img
                    src={img.image_data}
                    alt={img.caption || type}
                    style={{ width: '100%', height: 120, objectFit: 'cover', borderRadius: 6 }}
                  />
                  {img.caption && <div style={{ fontSize: '0.82rem' }}>{img.caption}</div>}
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                    <span className="muted" style={{ fontSize: '0.75rem' }}>
                      {Math.round((img.file_size || 0) / 1024)} KB
                    </span>
                    <button type="button" className="btn btn-danger btn-sm" onClick={() => handleDelete(img.id)}>
                      Delete
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>

        <div className="modal-footer">
          <button className="btn btn-secondary" onClick={onClose}>
            Close
          </button>
        </div>
      </div>
    </div>
  )
}
