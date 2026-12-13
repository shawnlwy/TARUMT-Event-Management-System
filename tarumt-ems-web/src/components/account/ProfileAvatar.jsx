/**
 * Author: TAN LI JUN
 * Module: Module 1 - Account Management
 */

import { useEffect, useState } from 'react'
import { profileApi } from '../../api/profileApi'

const imageTypes = ['image/jpeg', 'image/png', 'image/webp']

export default function ProfileAvatar({ user, admin = false, alt = '' }) {
  const id = user?.id
  const photo = user?.profile_photo_url
  const key = JSON.stringify([id, photo, admin])
  const [image, setImage] = useState(null)

  useEffect(() => {
    if (!id || !photo) return

    const controller = new AbortController()
    let cancelled = false
    let objectUrl

    async function load() {
      try {
        const response = admin
          ? await profileApi.getUserPhoto(id, controller.signal)
          : await profileApi.getPhoto(controller.signal)
        if (cancelled || !imageTypes.includes(response.data?.type)) return
        objectUrl = URL.createObjectURL(response.data)
        setImage({ key, url: objectUrl })
      } catch {
        // A missing photo or failed request falls back to the initial.
      }
    }

    load()
    return () => {
      cancelled = true
      controller.abort()
      if (objectUrl) URL.revokeObjectURL(objectUrl)
    }
  }, [id, photo, admin, key])

  const src = photo && image?.key === key ? image.url : null
  if (!src) return user?.full_name?.charAt(0).toUpperCase() || 'U'

  return (
    <img
      src={src}
      alt={alt}
      onError={() => setImage(current => current?.url === src ? null : current)}
    />
  )
}
