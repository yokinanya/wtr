import { embedBitInBlock, extractBitScore } from "./dct"
import { createFrame, verifyFrame } from "./frame"
import { createBlockSchedule } from "./schedule"
import { BIT_REPEAT_COUNT } from "./constants"

export type EmbeddedWatermark = Readonly<{
  image: ImageData
  assetId: Uint8Array
  perAssetKey: Uint8Array
}>

export async function embedRobustWatermark(
  source: ImageData,
  masterKey: Uint8Array,
): Promise<EmbeddedWatermark> {
  const image = new ImageData(new Uint8ClampedArray(source.data), source.width, source.height)
  const frame = await createFrame(masterKey)
  const schedules = await createBlockSchedule(image, frame.perAssetKey)

  schedules.forEach((schedule) => {
    schedule.forEach(({ blockIndex, pairIndex }, index) => {
      const bitIndex = Math.floor(index / BIT_REPEAT_COUNT)
      embedBitInBlock({
        pixels: image.data, width: image.width, blockIndex,
        bit: frame.bits[bitIndex], pairIndex,
      })
    })
  })
  return { image, assetId: frame.assetId, perAssetKey: frame.perAssetKey }
}

export async function extractRobustWatermark(
  image: ImageData,
  perAssetKey: Uint8Array,
): Promise<Uint8Array> {
  const schedules = await createBlockSchedule(image, perAssetKey)
  const failures: Error[] = []
  const scores = schedules.map((schedule) => collapseRepeatedScores(
    schedule.map(({ blockIndex, pairIndex }) =>
      extractBitScore({ pixels: image.data, width: image.width, blockIndex, pairIndex }),
    ),
  ))
  const copies = scores.map((copy) => copy.map((score) => Number(score < 0)))
  const candidates = [combineScores(scores), ...copies]

  for (const bits of candidates) {
    try {
      return await verifyFrame(bits, perAssetKey)
    } catch (error) {
      failures.push(error instanceof Error ? error : new Error(String(error)))
    }
  }
  throw new AggregateError(failures, "所有空间副本均未通过 BCH/HMAC 验证。")
}

function collapseRepeatedScores(scores: readonly number[]): number[] {
  const collapsed: number[] = []
  for (let index = 0; index < scores.length; index += BIT_REPEAT_COUNT) {
    const group = scores.slice(index, index + BIT_REPEAT_COUNT)
    collapsed.push(group.reduce((sum, score) => sum + score, 0))
  }
  return collapsed
}

function combineScores(copies: readonly number[][]): number[] {
  if (!copies[0]) throw new Error("隐水印缺少空间副本。")
  return copies[0].map((_, index) => {
    const confidence = copies.reduce((sum, copy) => sum + copy[index], 0)
    return Number(confidence < 0)
  })
}
