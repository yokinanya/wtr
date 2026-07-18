import type { MarkerPlacement } from "./types"

import { MARKER_MARGIN_RATIO } from "./constants"

const ANALYSIS_SIZE = 256
const WINDOW_WIDTH_RATIO = 0.32
const WINDOW_HEIGHT_RATIO = 0.2
const DARK_THRESHOLD = 145
const SEARCH_COLUMNS = 9
const SEARCH_ROWS = 7

export type PlacementFootprint = Readonly<{
  widthRatio: number
  heightRatio: number
}>

const DEFAULT_FOOTPRINT: PlacementFootprint = Object.freeze({
  widthRatio: WINDOW_WIDTH_RATIO,
  heightRatio: WINDOW_HEIGHT_RATIO,
})

type IntegralMap = Readonly<{
  width: number
  height: number
  stride: number
  data: Float64Array
}>

export async function analyzeMarkerPlacement(
  file: Blob,
  footprint: PlacementFootprint = DEFAULT_FOOTPRINT,
): Promise<MarkerPlacement> {
  const bitmap = await createImageBitmap(file)
  const placement = analyzeBitmap(bitmap, footprint)
  bitmap.close()
  return placement
}

export async function analyzeMarkerColor(
  file: Blob,
  position: Readonly<{ x: number; y: number }>,
  footprint: PlacementFootprint = DEFAULT_FOOTPRINT,
): Promise<MarkerPlacement["color"]> {
  const bitmap = await createImageBitmap(file)
  const image = readBitmap(bitmap)
  bitmap.close()
  return chooseMarkerColor(image, position, footprint)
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

function analyzeBitmap(bitmap: ImageBitmap, footprint: PlacementFootprint = DEFAULT_FOOTPRINT): MarkerPlacement {
  return choosePlacement(readBitmap(bitmap), footprint)
}

function readBitmap(bitmap: ImageBitmap): ImageData {
  const scale = Math.min(1, ANALYSIS_SIZE / Math.max(bitmap.width, bitmap.height))
  const width = Math.max(1, Math.round(bitmap.width * scale))
  const height = Math.max(1, Math.round(bitmap.height * scale))
  const canvas = new OffscreenCanvas(width, height)
  const context = canvas.getContext("2d", { willReadFrequently: true })
  if (!context) {
    throw new Error("浏览器无法创建水印位置分析画布。")
  }
  context.drawImage(bitmap, 0, 0, width, height)
  return context.getImageData(0, 0, width, height)
}

export function choosePlacement(
  image: ImageData,
  footprint: PlacementFootprint = DEFAULT_FOOTPRINT,
): MarkerPlacement {
  const luminance = readLuminanceMap(image)
  const luminanceIntegral = buildIntegralMap(luminance, image.width, image.height)
  const saliencyIntegral = buildSaliencyIntegral(luminance, luminanceIntegral)
  const scored = createCandidates(image, footprint).map(({ x, y }) => scoreCandidate(
    image,
    saliencyIntegral,
    luminanceIntegral,
    x,
    y,
    footprint,
  )).toSorted((left, right) => left.score - right.score)
  const best = scored[0]
  if (!best) throw new Error("无法分析可见标记位置。")
  return { x: best.x, y: best.y, color: best.luminance < DARK_THRESHOLD ? "#f8fafc" : "#111827" }
}

export function chooseMarkerColor(
  image: ImageData,
  position: Readonly<{ x: number; y: number }>,
  footprint: PlacementFootprint = DEFAULT_FOOTPRINT,
): MarkerPlacement["color"] {
  const luminance = readLuminanceMap(image)
  const integral = buildIntegralMap(luminance, image.width, image.height)
  const average = readIntegralAverage(integral, getRegion(image, position.x, position.y, footprint))
  return average < DARK_THRESHOLD ? "#f8fafc" : "#111827"
}

function buildSaliencyIntegral(luminance: Float64Array, integral: IntegralMap): IntegralMap {
  const saliency = new Float64Array(luminance.length)
  for (let y = 0; y < integral.height; y += 1) {
    for (let x = 0; x < integral.width; x += 1) {
      const index = y * integral.width + x
      const value = luminance[index]
      const horizontal = x + 1 < integral.width ? Math.abs(value - luminance[index + 1]) : 0
      const vertical = y + 1 < integral.height ? Math.abs(value - luminance[index + integral.width]) : 0
      const localContrast = Math.abs(value - readRegionAverage(integral, x, y, 2))
      const broadContrast = Math.abs(value - readRegionAverage(integral, x, y, 8))
      saliency[index] = (horizontal + vertical) * 0.8 + localContrast * 0.7 + broadContrast * 0.35
    }
  }
  return buildIntegralMap(saliency, integral.width, integral.height)
}

function createCandidates(image: ImageData, footprint: PlacementFootprint) {
  const windowWidth = Math.max(1, Math.round(image.width * footprint.widthRatio))
  const windowHeight = Math.max(1, Math.round(image.height * footprint.heightRatio))
  const minimumX = Math.min(image.width / 2, windowWidth / 2 + image.width * MARKER_MARGIN_RATIO)
  const maximumX = Math.max(image.width / 2, image.width - minimumX)
  const minimumY = Math.min(image.height / 2, windowHeight / 2 + image.height * MARKER_MARGIN_RATIO)
  const maximumY = Math.max(image.height / 2, image.height - minimumY)
  return createAxis(minimumX, maximumX, SEARCH_COLUMNS).flatMap((x) =>
    createAxis(minimumY, maximumY, SEARCH_ROWS).map((y) => ({ x: x / image.width, y: y / image.height })))
}

function createAxis(start: number, end: number, count: number): number[] {
  if (start === end || count <= 1) return [start]
  return Array.from({ length: count }, (_, index) => start + (end - start) * index / (count - 1))
}

function scoreCandidate(
  image: ImageData,
  saliency: IntegralMap,
  luminance: IntegralMap,
  xRatio: number,
  yRatio: number,
  footprint: PlacementFootprint,
) {
  const region = getRegion(image, xRatio, yRatio, footprint)
  const averageSaliency = readIntegralAverage(saliency, region)
  const averageLuminance = readIntegralAverage(luminance, region)
  return {
    x: xRatio,
    y: yRatio,
    luminance: averageLuminance,
    score: averageSaliency + getPositionPenalty(xRatio, yRatio),
  }
}

function getPositionPenalty(x: number, y: number): number {
  const centerDistance = Math.hypot(x - 0.5, y - 0.5)
  const centerPenalty = Math.max(0, 0.42 - centerDistance) * 18
  const cornerDistance = Math.min(
    Math.hypot(x - 0.2, y - 0.16),
    Math.hypot(x - 0.8, y - 0.16),
    Math.hypot(x - 0.2, y - 0.84),
    Math.hypot(x - 0.8, y - 0.84),
  )
  return centerPenalty + cornerDistance * 5 + (1 - y) * 0.3 + (1 - x) * 0.15
}

function getRegion(image: ImageData, x: number, y: number, footprint: PlacementFootprint) {
  const halfWidth = image.width * footprint.widthRatio / 2
  const halfHeight = image.height * footprint.heightRatio / 2
  return {
    left: Math.max(0, Math.floor(image.width * x - halfWidth)),
    right: Math.min(image.width, Math.ceil(image.width * x + halfWidth)),
    top: Math.max(0, Math.floor(image.height * y - halfHeight)),
    bottom: Math.min(image.height, Math.ceil(image.height * y + halfHeight)),
  }
}

function readLuminanceMap(image: ImageData): Float64Array {
  const result = new Float64Array(image.width * image.height)
  for (let pixel = 0; pixel < result.length; pixel += 1) {
    const index = pixel * 4
    const alpha = image.data[index + 3] / 255
    const luminance = image.data[index] * 0.299
      + image.data[index + 1] * 0.587
      + image.data[index + 2] * 0.114
    result[pixel] = luminance * alpha + 255 * (1 - alpha)
  }
  return result
}

function buildIntegralMap(values: Float64Array, width: number, height: number): IntegralMap {
  const stride = width + 1
  const data = new Float64Array(stride * (height + 1))
  for (let y = 0; y < height; y += 1) {
    let rowSum = 0
    for (let x = 0; x < width; x += 1) {
      rowSum += values[y * width + x]
      data[(y + 1) * stride + x + 1] = data[y * stride + x + 1] + rowSum
    }
  }
  return { width, height, stride, data }
}

function readRegionAverage(
  integral: IntegralMap,
  centerX: number,
  centerY: number,
  radius: number,
): number {
  return readIntegralAverage(integral, {
    left: Math.max(0, centerX - radius),
    right: Math.min(integral.width, centerX + radius + 1),
    top: Math.max(0, centerY - radius),
    bottom: Math.min(integral.height, centerY + radius + 1),
  })
}

function readIntegralAverage(
  integral: IntegralMap,
  region: Readonly<{ left: number; right: number; top: number; bottom: number }>,
): number {
  const { data, stride } = integral
  const sum = data[region.bottom * stride + region.right]
    - data[region.top * stride + region.right]
    - data[region.bottom * stride + region.left]
    + data[region.top * stride + region.left]
  return sum / ((region.right - region.left) * (region.bottom - region.top))
}
