export function normalizeImageWatermarkAlpha(bitmap: ImageBitmap) {
  const canvas = document.createElement("canvas")
  const context = canvas.getContext("2d", { willReadFrequently: true })

  if (!context) {
    throw new Error("当前浏览器无法处理图片水印。")
  }

  canvas.width = bitmap.width
  canvas.height = bitmap.height
  context.drawImage(bitmap, 0, 0)

  const imageData = context.getImageData(0, 0, canvas.width, canvas.height)
  const data = imageData.data
  let maxAlpha = 0

  for (let index = 3; index < data.length; index += 4) {
    maxAlpha = Math.max(maxAlpha, data[index])
  }

  if (maxAlpha > 0 && maxAlpha < 255) {
    const multiplier = 255 / maxAlpha

    for (let index = 3; index < data.length; index += 4) {
      data[index] = Math.min(255, Math.round(data[index] * multiplier))
    }

    context.putImageData(imageData, 0, 0)
  }

  return canvas
}