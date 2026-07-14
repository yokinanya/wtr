import {
  BLOCK_SIZE,
  EMBEDDED_BITS_PER_COPY,
  FRAME_REPEAT_COUNT,
  MIN_BLOCK_ALPHA,
} from "./constants"
import { toArrayBuffer } from "./bytes"

export type ScheduledBlock = Readonly<{ blockIndex: number; pairIndex: number }>

export async function createBlockSchedule(
  image: ImageData,
  key: Uint8Array,
): Promise<readonly ScheduledBlock[][]> {
  const regions = createRegionCandidates(image)
  const schedules = await Promise.all(
    regions.map((candidates, region) => shuffleCandidates(candidates, key, region)),
  )
  schedules.forEach(assertCapacity)
  return schedules.map((schedule) => schedule.slice(0, EMBEDDED_BITS_PER_COPY))
}

function createRegionCandidates(image: ImageData): readonly number[][] {
  const blocksX = Math.floor(image.width / BLOCK_SIZE)
  const blocksY = Math.floor(image.height / BLOCK_SIZE)
  const regions = Array.from({ length: FRAME_REPEAT_COUNT }, () => [] as number[])

  for (let blockY = 0; blockY < blocksY; blockY += 1) {
    for (let blockX = 0; blockX < blocksX; blockX += 1) {
      const index = blockY * blocksX + blockX
      if (!isOpaqueBlock(image, blockX, blockY)) continue
      const region = index % FRAME_REPEAT_COUNT
      regions[region].push(index)
    }
  }
  return regions
}

function isOpaqueBlock(image: ImageData, blockX: number, blockY: number): boolean {
  let alpha = 0
  for (let y = 0; y < BLOCK_SIZE; y += 1) {
    for (let x = 0; x < BLOCK_SIZE; x += 1) {
      const pixel = ((blockY * BLOCK_SIZE + y) * image.width + blockX * BLOCK_SIZE + x) * 4
      alpha += image.data[pixel + 3]
    }
  }
  return alpha / (BLOCK_SIZE * BLOCK_SIZE) >= MIN_BLOCK_ALPHA
}

async function shuffleCandidates(
  candidates: readonly number[],
  key: Uint8Array,
  region: number,
): Promise<ScheduledBlock[]> {
  const random = await createRandomWords(key, region, candidates.length)
  const result = candidates.map((blockIndex, index) => ({
    blockIndex,
    pairIndex: random[index] % 4,
  }))
  for (let index = result.length - 1; index > 0; index -= 1) {
    const target = random[index] % (index + 1)
    const current = result[index]
    result[index] = result[target]
    result[target] = current
  }
  return result
}

async function createRandomWords(
  keyBytes: Uint8Array,
  region: number,
  count: number,
): Promise<Uint32Array> {
  const key = await crypto.subtle.importKey("raw", toArrayBuffer(keyBytes), "AES-CTR", false, ["encrypt"])
  const counter = new Uint8Array(16)
  counter[15] = region
  const stream = await crypto.subtle.encrypt(
    { name: "AES-CTR", counter, length: 64 },
    key,
    new Uint8Array(count * 4),
  )
  return new Uint32Array(stream)
}

function assertCapacity(schedule: readonly ScheduledBlock[]): void {
  if (schedule.length < EMBEDDED_BITS_PER_COPY) {
    throw new Error(
      `图片有效容量不足：每个区域至少需要 ${EMBEDDED_BITS_PER_COPY} 个不透明 8×8 块。`,
    )
  }
}
