import type { MarkerPlacement } from "./types"

const ANALYSIS_SIZE = 256
const WINDOW_WIDTH_RATIO = 0.34
const WINDOW_HEIGHT_RATIO = 0.22
const SAMPLE_STEP = 3
const DARK_THRESHOLD = 145
const CANDIDATES = Object.freeze([
  [0.22, 0.16], [0.5, 0.16], [0.78, 0.16],
  [0.18, 0.5], [0.82, 0.5],
  [0.22, 0.84], [0.5, 0.84], [0.78, 0.84],
] as const)

export async function analyzeMarkerPlacement(file: Blob): Promise<MarkerPlacement> {
  const bitmap = await createImageBitmap(file)
  const placement = analyzeBitmap(bitmap)
  bitmap.close()
  return placement
}

export async function readImageMetadata(file: Blob) {
  const bitmap = await createImageBitmap(file)
  const metadata = {
    width: bitmap.width,
    height: bitmap.height,
    markerPlacement: analyzeBitmap(bitmap),
  }
  bitmap.close()
  return metadata
}

function analyzeBitmap(bitmap: ImageBitmap): MarkerPlacement {
  const scale = Math.min(1, ANALYSIS_SIZE / Math.max(bitmap.width, bitmap.height))
  const width = Math.max(1, Math.round(bitmap.width * scale))
  const height = Math.max(1, Math.round(bitmap.height * scale))
  const canvas = new OffscreenCanvas(width, height)
  const context = canvas.getContext("2d", { willReadFrequently: true })
  if (!context) {
    throw new Error("浏览器无法创建水印位置分析画布。")
  }
  context.drawImage(bitmap, 0, 0, width, height)
  return choosePlacement(context.getImageData(0, 0, width, height))
}

export function choosePlacement(image: ImageData): MarkerPlacement {
  const scored = CANDIDATES.map(([x, y]) => scoreCandidate(image, x, y))
    .toSorted((left, right) => left.score - right.score)
  const best = scored[0]
  if (!best) throw new Error("无法分析可见标记位置。")
  return { x: best.x, y: best.y, color: best.luminance < DARK_THRESHOLD ? "#f8fafc" : "#111827" }
}

function scoreCandidate(image: ImageData, xRatio: number, yRatio: number) {
  const region = getRegion(image, xRatio, yRatio)
  let sum = 0
  let squared = 0
  let edges = 0
  let count = 0
  let previous = 0

  for (let y = region.top; y < region.bottom; y += SAMPLE_STEP) {
    for (let x = region.left; x < region.right; x += SAMPLE_STEP) {
      const luminance = readLuminance(image, x, y)
      sum += luminance
      squared += luminance * luminance
      if (count > 0) edges += Math.abs(luminance - previous)
      previous = luminance
      count += 1
    }
  }
  const average = sum / count
  const variance = squared / count - average * average
  return { x: xRatio, y: yRatio, luminance: average, score: variance + edges / count }
}

function getRegion(image: ImageData, x: number, y: number) {
  const halfWidth = image.width * WINDOW_WIDTH_RATIO / 2
  const halfHeight = image.height * WINDOW_HEIGHT_RATIO / 2
  return {
    left: Math.max(0, Math.floor(image.width * x - halfWidth)),
    right: Math.min(image.width, Math.ceil(image.width * x + halfWidth)),
    top: Math.max(0, Math.floor(image.height * y - halfHeight)),
    bottom: Math.min(image.height, Math.ceil(image.height * y + halfHeight)),
  }
}

function readLuminance(image: ImageData, x: number, y: number): number {
  const index = (y * image.width + x) * 4
  return image.data[index] * 0.299
    + image.data[index + 1] * 0.587
    + image.data[index + 2] * 0.114
}
