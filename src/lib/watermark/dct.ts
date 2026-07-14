import { BLOCK_SIZE, QIM_STEP } from "./constants"

const BLOCK_AREA = BLOCK_SIZE * BLOCK_SIZE
const COSINES = createCosines()
const NORMALIZERS = Array.from(
  { length: BLOCK_SIZE },
  (_, index) => (index === 0 ? 1 / Math.sqrt(2) : 1),
)
const COEFFICIENT_PAIRS = Object.freeze([
  [0, 1, 1, 0], [0, 2, 2, 0], [1, 1, 0, 2], [1, 2, 2, 1],
] as const)

type BlockInput = Readonly<{
  pixels: Uint8ClampedArray
  width: number
  blockIndex: number
  pairIndex: number
}>

export function embedBitInBlock(input: BlockInput & Readonly<{ bit: number }>): void {
  const { pixels, width, blockIndex, bit, pairIndex } = input
  const origin = getBlockOrigin(width, blockIndex)
  const luminance = readLuminanceBlock(pixels, width, origin)
  const coefficients = forwardDct(luminance)
  const [first, second] = coefficientIndexes(pairIndex)
  const difference = coefficients[first] - coefficients[second]
  const adjustment = (nearestParityValue(difference, bit) - difference) / 2

  coefficients[first] += adjustment
  coefficients[second] -= adjustment
  writeLuminanceDelta({
    pixels, width, origin, before: luminance, after: inverseDct(coefficients),
  })
}

export function extractBitFromBlock(input: BlockInput): number {
  return extractBitScore(input) < 0 ? 1 : 0
}

export function extractBitScore(input: BlockInput): number {
  const origin = getBlockOrigin(input.width, input.blockIndex)
  const coefficients = forwardDct(readLuminanceBlock(input.pixels, input.width, origin))
  const [first, second] = coefficientIndexes(input.pairIndex)
  return Math.cos(Math.PI * (coefficients[first] - coefficients[second]) / QIM_STEP)
}

function coefficientIndexes(pairIndex: number): readonly [number, number] {
  const [u1, v1, u2, v2] = COEFFICIENT_PAIRS[pairIndex % COEFFICIENT_PAIRS.length]
  return [u1 * BLOCK_SIZE + v1, u2 * BLOCK_SIZE + v2]
}

function nearestParityValue(value: number, bit: number): number {
  const rounded = Math.round(value / QIM_STEP)
  if (Math.abs(rounded) % 2 === bit) return rounded * QIM_STEP
  const lower = rounded - 1
  const upper = rounded + 1
  return Math.abs(value - lower * QIM_STEP) < Math.abs(value - upper * QIM_STEP)
    ? lower * QIM_STEP : upper * QIM_STEP
}

function forwardDct(input: Float64Array): Float64Array {
  const output = new Float64Array(BLOCK_AREA)
  for (let u = 0; u < BLOCK_SIZE; u += 1) {
    for (let v = 0; v < BLOCK_SIZE; v += 1) {
      output[u * BLOCK_SIZE + v] = 0.25 * NORMALIZERS[u] * NORMALIZERS[v]
        * sumForward(input, u, v)
    }
  }
  return output
}

function sumForward(input: Float64Array, u: number, v: number): number {
  let sum = 0
  for (let x = 0; x < BLOCK_SIZE; x += 1) {
    for (let y = 0; y < BLOCK_SIZE; y += 1) {
      sum += input[x * BLOCK_SIZE + y] * COSINES[u][x] * COSINES[v][y]
    }
  }
  return sum
}

function inverseDct(input: Float64Array): Float64Array {
  const output = new Float64Array(BLOCK_AREA)
  for (let x = 0; x < BLOCK_SIZE; x += 1) {
    for (let y = 0; y < BLOCK_SIZE; y += 1) {
      output[x * BLOCK_SIZE + y] = 0.25 * sumInverse(input, x, y)
    }
  }
  return output
}

function sumInverse(input: Float64Array, x: number, y: number): number {
  let sum = 0
  for (let u = 0; u < BLOCK_SIZE; u += 1) {
    for (let v = 0; v < BLOCK_SIZE; v += 1) {
      sum += NORMALIZERS[u] * NORMALIZERS[v] * input[u * BLOCK_SIZE + v]
        * COSINES[u][x] * COSINES[v][y]
    }
  }
  return sum
}

function readLuminanceBlock(
  pixels: Uint8ClampedArray,
  width: number,
  origin: Readonly<{ x: number; y: number }>,
): Float64Array {
  const result = new Float64Array(BLOCK_AREA)
  for (let x = 0; x < BLOCK_SIZE; x += 1) {
    for (let y = 0; y < BLOCK_SIZE; y += 1) {
      const pixel = ((origin.y + x) * width + origin.x + y) * 4
      result[x * BLOCK_SIZE + y] = luminance(pixels, pixel)
    }
  }
  return result
}

function writeLuminanceDelta(input: Readonly<{
  pixels: Uint8ClampedArray
  width: number
  origin: Readonly<{ x: number; y: number }>
  before: Float64Array
  after: Float64Array
}>): void {
  const { pixels, width, origin, before, after } = input
  for (let x = 0; x < BLOCK_SIZE; x += 1) {
    for (let y = 0; y < BLOCK_SIZE; y += 1) {
      const blockPixel = x * BLOCK_SIZE + y
      const pixel = ((origin.y + x) * width + origin.x + y) * 4
      const delta = after[blockPixel] - before[blockPixel]
      pixels[pixel] = clampByte(pixels[pixel] + delta)
      pixels[pixel + 1] = clampByte(pixels[pixel + 1] + delta)
      pixels[pixel + 2] = clampByte(pixels[pixel + 2] + delta)
    }
  }
}

function getBlockOrigin(width: number, blockIndex: number) {
  const blocksPerRow = Math.floor(width / BLOCK_SIZE)
  return {
    x: (blockIndex % blocksPerRow) * BLOCK_SIZE,
    y: Math.floor(blockIndex / blocksPerRow) * BLOCK_SIZE,
  }
}

function luminance(pixels: Uint8ClampedArray, index: number): number {
  return pixels[index] * 0.299 + pixels[index + 1] * 0.587 + pixels[index + 2] * 0.114
}

function clampByte(value: number): number {
  return Math.min(255, Math.max(0, Math.round(value)))
}

function createCosines(): readonly number[][] {
  return Array.from({ length: BLOCK_SIZE }, (_, frequency) =>
    Array.from({ length: BLOCK_SIZE }, (_, position) =>
      Math.cos(((2 * position + 1) * frequency * Math.PI) / (2 * BLOCK_SIZE)),
    ),
  )
}
