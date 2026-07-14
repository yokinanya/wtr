import { beforeAll, describe, expect, it } from "vitest"
import jpeg from "jpeg-js"
import sharp from "sharp"

import { embedRobustWatermark, extractRobustWatermark } from "./robust"

const IMAGE_SIZE = 400

beforeAll(() => {
  if ("ImageData" in globalThis) return
  class TestImageData {
    readonly data: Uint8ClampedArray
    readonly width: number
    readonly height: number

    constructor(data: Uint8ClampedArray, width: number, height: number) {
      this.data = data
      this.width = width
      this.height = height
    }
  }
  Object.defineProperty(globalThis, "ImageData", { value: TestImageData })
})

describe("network-v1 core watermark", () => {
  it("round-trips a frame after pixel quantization", async () => {
    const masterKey = crypto.getRandomValues(new Uint8Array(32))
    const source = createTexturedImage()
    const embedded = await embedRobustWatermark(source, masterKey)
    const assetId = await extractRobustWatermark(embedded.image, embedded.perAssetKey)
    expect(assetId).toEqual(embedded.assetId)
  }, 30_000)

  it("meets the visual distortion floor", async () => {
    const source = createTexturedImage()
    const embedded = await embedRobustWatermark(
      source,
      crypto.getRandomValues(new Uint8Array(32)),
    )
    expect(calculatePsnr(source, embedded.image)).toBeGreaterThanOrEqual(45)
  }, 30_000)

  it("survives color quantization used as a recompression proxy", async () => {
    const embedded = await embedRobustWatermark(
      createTexturedImage(),
      crypto.getRandomValues(new Uint8Array(32)),
    )
    const attacked = quantizeColors(embedded.image, 4)
    const assetId = await extractRobustWatermark(attacked, embedded.perAssetKey)
    expect(assetId).toEqual(embedded.assetId)
  }, 30_000)

  it("rejects an unrelated detection key", async () => {
    const masterKey = crypto.getRandomValues(new Uint8Array(32))
    const embedded = await embedRobustWatermark(createTexturedImage(), masterKey)
    const wrongKey = crypto.getRandomValues(new Uint8Array(32))
    await expect(extractRobustWatermark(embedded.image, wrongKey)).rejects.toThrow()
  }, 30_000)
})

describe("network-v1 transformation profile", () => {
  it.each([60, 75])("survives JPEG quality %i", async (quality) => {
    const embedded = await embedRobustWatermark(
      createTexturedImage(),
      crypto.getRandomValues(new Uint8Array(32)),
    )
    const encoded = jpeg.encode({
      data: Buffer.from(embedded.image.data),
      width: embedded.image.width,
      height: embedded.image.height,
    }, quality)
    const decoded = jpeg.decode(encoded.data, { useTArray: true, formatAsRGBA: true })
    const attacked = new ImageData(
      new Uint8ClampedArray(decoded.data),
      decoded.width,
      decoded.height,
    )
    const assetId = await extractRobustWatermark(attacked, embedded.perAssetKey)
    expect(assetId).toEqual(embedded.assetId)
  }, 30_000)

  it("survives 125% enlargement", async () => {
    const embedded = await embedRobustWatermark(
      createTexturedImage(),
      crypto.getRandomValues(new Uint8Array(32)),
    )
    const attacked = resizeBilinear(resizeBilinear(embedded.image, 500), IMAGE_SIZE)
    const assetId = await extractRobustWatermark(attacked, embedded.perAssetKey)
    expect(assetId).toEqual(embedded.assetId)
  }, 30_000)

  it.fails("documents the unsupported 50% resize boundary", async () => {
    const embedded = await embedRobustWatermark(
      createTexturedImage(),
      crypto.getRandomValues(new Uint8Array(32)),
    )
    const attacked = resizeBilinear(resizeBilinear(embedded.image, 200), IMAGE_SIZE)
    await extractRobustWatermark(attacked, embedded.perAssetKey)
  }, 30_000)

  it("survives WebP quality 75", async () => {
    const embedded = await embedRobustWatermark(
      createTexturedImage(),
      crypto.getRandomValues(new Uint8Array(32)),
    )
    const decoded = await encodeAndDecodeWebp(embedded.image)
    const assetId = await extractRobustWatermark(decoded, embedded.perAssetKey)
    expect(assetId).toEqual(embedded.assetId)
  }, 30_000)

})

function createTexturedImage(): ImageData {
  const data = new Uint8ClampedArray(IMAGE_SIZE * IMAGE_SIZE * 4)
  for (let y = 0; y < IMAGE_SIZE; y += 1) {
    for (let x = 0; x < IMAGE_SIZE; x += 1) {
      const offset = (y * IMAGE_SIZE + x) * 4
      data[offset] = (x * 7 + y * 3) % 220 + 18
      data[offset + 1] = (x * 2 + y * 5) % 210 + 24
      data[offset + 2] = (x * 3 + y * 2) % 215 + 20
      data[offset + 3] = 255
    }
  }
  return new ImageData(data, IMAGE_SIZE, IMAGE_SIZE)
}

function calculatePsnr(left: ImageData, right: ImageData): number {
  let error = 0
  for (let index = 0; index < left.data.length; index += 4) {
    for (let channel = 0; channel < 3; channel += 1) {
      const difference = left.data[index + channel] - right.data[index + channel]
      error += difference * difference
    }
  }
  const meanSquaredError = error / (left.width * left.height * 3)
  return 10 * Math.log10(255 * 255 / meanSquaredError)
}

function quantizeColors(image: ImageData, step: number): ImageData {
  const data = new Uint8ClampedArray(image.data)
  for (let index = 0; index < data.length; index += 4) {
    data[index] = Math.round(data[index] / step) * step
    data[index + 1] = Math.round(data[index + 1] / step) * step
    data[index + 2] = Math.round(data[index + 2] / step) * step
  }
  return new ImageData(data, image.width, image.height)
}

function resizeBilinear(image: ImageData, size: number): ImageData {
  const data = new Uint8ClampedArray(size * size * 4)
  const xRatio = image.width / size
  const yRatio = image.height / size
  for (let y = 0; y < size; y += 1) {
    for (let x = 0; x < size; x += 1) {
      const sourceX = (x + 0.5) * xRatio - 0.5
      const sourceY = (y + 0.5) * yRatio - 0.5
      interpolatePixel({ image, target: data, x, y, targetWidth: size, sourceX, sourceY })
    }
  }
  return new ImageData(data, size, size)
}

function interpolatePixel(input: Readonly<{
  image: ImageData
  target: Uint8ClampedArray
  x: number
  y: number
  targetWidth: number
  sourceX: number
  sourceY: number
}>): void {
  const { image, target, x, y, targetWidth, sourceX, sourceY } = input
  const left = Math.max(0, Math.floor(sourceX))
  const top = Math.max(0, Math.floor(sourceY))
  const right = Math.min(image.width - 1, left + 1)
  const bottom = Math.min(image.height - 1, top + 1)
  const xWeight = sourceX - Math.floor(sourceX)
  const yWeight = sourceY - Math.floor(sourceY)
  for (let channel = 0; channel < 4; channel += 1) {
    const topValue = pixel(image, top * image.width + left, channel) * (1 - xWeight)
      + pixel(image, top * image.width + right, channel) * xWeight
    const bottomValue = pixel(image, bottom * image.width + left, channel) * (1 - xWeight)
      + pixel(image, bottom * image.width + right, channel) * xWeight
    target[(y * targetWidth + x) * 4 + channel] = topValue * (1 - yWeight) + bottomValue * yWeight
  }
}

function pixel(image: ImageData, index: number, channel: number): number {
  return image.data[index * 4 + channel]
}

async function encodeAndDecodeWebp(image: ImageData): Promise<ImageData> {
  const input = Buffer.from(image.data)
  const encoded = await sharp(input, {
    raw: { width: image.width, height: image.height, channels: 4 },
  }).webp({ quality: 75 }).toBuffer()
  const decoded = await sharp(encoded).ensureAlpha().raw().toBuffer({ resolveWithObject: true })
  return new ImageData(
    new Uint8ClampedArray(decoded.data),
    decoded.info.width,
    decoded.info.height,
  )
}
