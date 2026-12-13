/**
 * Author: CHEE CHUUN MUN
 * Module: Module 2 - Event Planning and Approval
 */

const ALLOWED_TYPES = ['image/jpeg', 'image/png', 'image/webp']
const MAX_BYTES = 2 * 1024 * 1024 // 2 MB

export async function readImageFilesAsBase64(fileList) {
  const files = Array.from(fileList || [])
  const results = []

  for (const file of files) {
    if (!ALLOWED_TYPES.includes(file.type)) {
      throw new Error(`"${file.name}" is not a supported format. Only JPEG, PNG, and WebP are allowed.`)
    }
    if (file.size > MAX_BYTES) {
      throw new Error(`"${file.name}" exceeds the 2 MB maximum size limit.`)
    }

    const data = await new Promise((resolve, reject) => {
      const reader = new FileReader()
      reader.onload = () => resolve(reader.result)
      reader.onerror = () => reject(new Error(`Failed to read "${file.name}".`))
      reader.readAsDataURL(file)
    })

    results.push({ data, caption: '' })
  }

  return results
}
