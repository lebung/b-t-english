// Thu nhỏ ảnh chụp câu hỏi trước khi gửi AI (máy chủ nhận tối đa 4 MB): cạnh dài ≤ 2000 px, JPEG
import { blobToBase64 } from '../ai'

export const MAX_SOURCE_IMAGE = 25 * 1024 * 1024
const MAX_SIDE = 2000
const MAX_BYTES = 3.5 * 1024 * 1024

// Đọc ảnh thành phần tử vẽ được (createImageBitmap nếu có, không thì <img>)
async function decode(
  file: Blob,
): Promise<{ img: CanvasImageSource; width: number; height: number; close: () => void }> {
  if (typeof createImageBitmap === 'function') {
    try {
      const bmp = await createImageBitmap(file)
      return { img: bmp, width: bmp.width, height: bmp.height, close: () => bmp.close() }
    } catch {
      // Safari cũ không giải được HEIC bằng createImageBitmap: thử <img>
    }
  }
  const url = URL.createObjectURL(file)
  const img = new Image()
  await new Promise<void>((resolve, reject) => {
    img.onload = () => resolve()
    img.onerror = () => reject(new Error('Không đọc được ảnh này.'))
    img.src = url
  })
  return { img, width: img.naturalWidth, height: img.naturalHeight, close: () => URL.revokeObjectURL(url) }
}

// Ảnh base64 sẵn gửi máy chủ
export async function prepareImage(file: File): Promise<{ base64: string; mimeType: string }> {
  if (file.size > MAX_SOURCE_IMAGE) throw new Error('Ảnh quá lớn (tối đa 25 MB).')
  const small = file.size <= MAX_BYTES && ['image/jpeg', 'image/png', 'image/webp'].includes(file.type)
  let d: Awaited<ReturnType<typeof decode>> | null = null
  try {
    d = await decode(file)
  } catch (e) {
    if (small) return { base64: await blobToBase64(file), mimeType: file.type }
    throw e
  }
  try {
    const scale = Math.min(1, MAX_SIDE / Math.max(d.width, d.height))
    if (scale === 1 && small) return { base64: await blobToBase64(file), mimeType: file.type }
    const canvas = document.createElement('canvas')
    canvas.width = Math.max(1, Math.round(d.width * scale))
    canvas.height = Math.max(1, Math.round(d.height * scale))
    const ctx = canvas.getContext('2d')
    if (!ctx) throw new Error('Không xử lý được ảnh.')
    ctx.fillStyle = 'white' // nền cho ảnh PNG trong suốt khi đổi sang JPEG
    ctx.fillRect(0, 0, canvas.width, canvas.height)
    ctx.drawImage(d.img, 0, 0, canvas.width, canvas.height)
    for (const quality of [0.85, 0.7, 0.55]) {
      const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, 'image/jpeg', quality))
      if (blob && blob.size <= MAX_BYTES) return { base64: await blobToBase64(blob), mimeType: 'image/jpeg' }
    }
    throw new Error('Ảnh quá lớn sau khi nén, hãy chụp gần hơn hoặc cắt bớt.')
  } finally {
    d.close()
  }
}
