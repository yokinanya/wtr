import sharp from "sharp"
import { beforeAll, expect, it } from "vitest"

import { embedRobustWatermark, extractRobustWatermark } from "./robust"

const IMAGE_WIDTH = 356
const IMAGE_HEIGHT = 320
const WEBP_QUALITY = 90
const MARKER_FONT_SIZE = 24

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

it.each(["png", "webp"])("survives visible marking before %s export", async (format) => {
  const marked = await drawMarker(createSource())
  const embedded = await embedRobustWatermark(marked, crypto.getRandomValues(new Uint8Array(32)))
  const encoded = await encode(embedded.image, format)
  const decoded = await decode(encoded)
  await expect(extractRobustWatermark(decoded, embedded.perAssetKey)).resolves.toEqual(embedded.assetId)
}, 30_000)

function createSource(): ImageData {
  const data = new Uint8ClampedArray(IMAGE_WIDTH * IMAGE_HEIGHT * 4)
  for (let index = 0; index < data.length; index += 4) {
    const pixel = index / 4
    data[index] = pixel % 241
    data[index + 1] = Math.floor(pixel / IMAGE_WIDTH) % 251
    data[index + 2] = (pixel * 7) % 239
    data[index + 3] = 255
  }
  return new ImageData(data, IMAGE_WIDTH, IMAGE_HEIGHT)
}

async function drawMarker(source: ImageData): Promise<ImageData> {
  const svg = `<svg width="${source.width}" height="${source.height}">
    <text x="50%" y="50%" text-anchor="middle" fill="white" fill-opacity="0.24"
      font-size="${MARKER_FONT_SIZE}" font-weight="700">© TEST 禁止转载</text></svg>`
  const output = await sharp(Buffer.from(source.data), {
    raw: { width: source.width, height: source.height, channels: 4 },
  }).composite([{ input: Buffer.from(svg), blend: "over" }]).ensureAlpha().raw()
    .toBuffer({ resolveWithObject: true })
  return new ImageData(new Uint8ClampedArray(output.data), output.info.width, output.info.height)
}

async function encode(image: ImageData, format: string): Promise<Buffer> {
  const pipeline = sharp(Buffer.from(image.data), {
    raw: { width: image.width, height: image.height, channels: 4 },
  })
  return format === "png" ? pipeline.png().toBuffer() : pipeline.webp({ quality: WEBP_QUALITY }).toBuffer()
}

async function decode(encoded: Buffer): Promise<ImageData> {
  const output = await sharp(encoded).ensureAlpha().raw().toBuffer({ resolveWithObject: true })
  return new ImageData(new Uint8ClampedArray(output.data), output.info.width, output.info.height)
}
