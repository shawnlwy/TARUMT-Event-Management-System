/**
 * Author: TAN LI JUN
 * Module: Module 1 - Account Management
 */

import { useEffect, useRef, useState } from 'react'
import ProfileDialog from './ProfileDialog'
import { getApiError } from '../../utils/apiError'

function ProfilePhotoDialog({ source, onClose, onUpload }) {
  const camera = source === 'camera'
  const [file, setFile] = useState(camera ? null : source)
  const [ready, setReady] = useState(false)
  const [busy, setBusy] = useState('')
  const [error, setError] = useState('')
  const videoRef = useRef(null)
  const imageRef = useRef(null)

  useEffect(() => {
    if (file || !camera) return
    let cancelled = false
    let stream

    async function openCamera() {
      try {
        if (!navigator.mediaDevices?.getUserMedia) {
          throw new Error(
            'Camera access requires HTTPS or localhost and a supported browser.',
          )
        }
        stream = await navigator.mediaDevices.getUserMedia({
          video: {
            facingMode: 'user',
            width: { ideal: 1280 },
            height: { ideal: 720 },
          },
          audio: false,
        })
        if (cancelled) {
          stream.getTracks().forEach((track) => track.stop())
          return
        }
        if (videoRef.current) videoRef.current.srcObject = stream
      } catch (error) {
        if (!cancelled) {
          setError(
            error.name === 'NotAllowedError'
              ? 'Camera permission was denied. Allow camera access or choose a photo instead.'
              : error.name === 'NotFoundError'
                ? 'No camera was found. Please choose a photo instead.'
                : 'Unable to open your camera. Check permissions and use HTTPS or localhost.',
          )
        }
      }
    }

    openCamera()
    return () => {
      cancelled = true
      stream?.getTracks().forEach((track) => track.stop())
    }
  }, [camera, file])

  useEffect(() => {
    if (!file || !imageRef.current) return
    const url = URL.createObjectURL(file)
    imageRef.current.src = url
    return () => URL.revokeObjectURL(url)
  }, [file])

  function capture() {
    const video = videoRef.current
    if (!video?.videoWidth || !video.videoHeight || busy) return
    setError('')
    setBusy('capture')
    const canvas = document.createElement('canvas')
    const scale = Math.min(
      1,
      1280 / Math.max(video.videoWidth, video.videoHeight),
    )
    canvas.width = Math.round(video.videoWidth * scale)
    canvas.height = Math.round(video.videoHeight * scale)
    const context = canvas.getContext('2d')
    if (!context) {
      setError('Unable to capture a photo. Please choose a file instead.')
      setBusy('')
      return
    }
    context.drawImage(video, 0, 0, canvas.width, canvas.height)
    canvas.toBlob(
      (blob) => {
        if (blob && blob.size <= 2 * 1024 * 1024) {
          setFile(new File([blob], 'camera-photo.jpg', { type: 'image/jpeg' }))
          setReady(false)
        } else {
          setError('Unable to capture a photo under 2 MB. Please try again.')
        }
        setBusy('')
      },
      'image/jpeg',
      0.85,
    )
  }

  async function upload() {
    if (!file || busy) return
    setBusy('upload')
    setError('')
    try {
      await onUpload(file)
    } catch (error) {
      setError(getApiError(error))
    } finally {
      setBusy('')
    }
  }

  return (
    <ProfileDialog
      title={file ? 'Preview profile photo' : 'Take a photo'}
      onClose={onClose}
      busy={Boolean(busy)}
    >
      <p className="profile-dialog-description">
        {file
          ? 'Check your photo before using it. Save Changes to upload.'
          : 'Allow camera access, then take a photo when you are ready.'}
      </p>
      {error && (
        <div className="auth-error" role="alert">
          {error}
        </div>
      )}
      <div className="profile-photo-preview">
        {file ? (
          <img
            ref={imageRef}
            alt="Selected profile photo"
            onError={() =>
              setError(
                'This image could not be displayed. Choose another photo.',
              )
            }
          />
        ) : (
          <video
            ref={videoRef}
            autoPlay
            muted
            playsInline
            onLoadedData={() => setReady(true)}
            aria-label="Live camera preview"
          />
        )}
      </div>
      <div className="profile-dialog-actions">
        <button
          type="button"
          className="account-button secondary"
          disabled={Boolean(busy)}
          onClick={onClose}
        >
          Cancel
        </button>
        {file && camera && (
          <button
            type="button"
            className="account-button secondary"
            disabled={Boolean(busy)}
            onClick={() => {
              setReady(false)
              setError('')
              setFile(null)
            }}
          >
            Retake
          </button>
        )}
        {file ? (
          <button
            type="button"
            className="account-button"
            disabled={Boolean(busy)}
            onClick={upload}
          >
            {busy === 'upload' ? 'Preparing...' : 'Use Photo'}
          </button>
        ) : (
          <button
            type="button"
            className="account-button"
            disabled={!ready || Boolean(busy)}
            onClick={capture}
          >
            {busy === 'capture' ? 'Capturing...' : 'Capture Photo'}
          </button>
        )}
      </div>
    </ProfileDialog>
  )
}

export default ProfilePhotoDialog
