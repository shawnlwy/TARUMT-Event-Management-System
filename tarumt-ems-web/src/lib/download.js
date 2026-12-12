import client from '../api/client'

/**
 * Download a file from the API with the user's session.
 *
 * A plain <a href="http://localhost:8000/..."> is a top-level cross-origin
 * navigation, which Sanctum's cookie (SPA) auth doesn't treat as coming from
 * the frontend — the request arrives unauthenticated. Going through the
 * credentialed axios client and saving the blob client-side avoids that.
 */
export async function downloadFile(path, filename) {
  const res = await client.get(path, { responseType: 'blob' })
  const url = URL.createObjectURL(res.data)
  const link = document.createElement('a')
  link.href = url
  link.download = filename
  document.body.appendChild(link)
  link.click()
  link.remove()
  URL.revokeObjectURL(url)
}
