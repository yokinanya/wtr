import { bytesToHex } from "./bytes"

const GRID_SIZE = 16

export function createPerceptualFingerprint(image: ImageData): string {
  const values = Array.from({ length: GRID_SIZE * GRID_SIZE }, (_, index) => {
    const x = Math.floor(((index % GRID_SIZE) + 0.5) * image.width / GRID_SIZE)
    const y = Math.floor((Math.floor(index / GRID_SIZE) + 0.5) * image.height / GRID_SIZE)
    return luminanceAt(image, x, y)
  })
  const average = values.reduce((sum, value) => sum + value, 0) / values.length
  const bytes = new Uint8Array(values.length / 8)
  values.forEach((value, index) => {
    if (value >= average) bytes[Math.floor(index / 8)] |= 1 << (7 - (index % 8))
  })
  return bytesToHex(bytes)
}

function luminanceAt(image: ImageData, x: number, y: number): number {
  const index = (y * image.width + x) * 4
  return image.data[index] * 0.299
    + image.data[index + 1] * 0.587
    + image.data[index + 2] * 0.114
}
