import {
  BCH_CODE_BITS,
  BCH_DATA_BITS,
  BCH_GENERATOR,
  BCH_MAX_ERRORS,
} from "./constants"

const CODEBOOK = Object.freeze(
  Array.from({ length: 1 << BCH_DATA_BITS }, (_, value) => encodeWord(value)),
)

export function encodeBch(bits: readonly number[]): number[] {
  const padded = [...bits]

  while (padded.length % BCH_DATA_BITS !== 0) padded.push(0)

  const encoded: number[] = []
  for (let offset = 0; offset < padded.length; offset += BCH_DATA_BITS) {
    const value = bitsToNumber(padded.slice(offset, offset + BCH_DATA_BITS))
    encoded.push(...numberToBits(CODEBOOK[value], BCH_CODE_BITS))
  }
  return encoded
}

export function decodeBch(bits: readonly number[]): number[] {
  if (bits.length % BCH_CODE_BITS !== 0) {
    throw new Error("BCH 数据长度无效。")
  }

  const decoded: number[] = []
  for (let offset = 0; offset < bits.length; offset += BCH_CODE_BITS) {
    const received = bitsToNumber(bits.slice(offset, offset + BCH_CODE_BITS))
    const value = decodeWord(received)
    decoded.push(...numberToBits(value, BCH_DATA_BITS))
  }
  return decoded
}

function encodeWord(value: number): number {
  let dividend = value << (BCH_CODE_BITS - BCH_DATA_BITS)
  const message = dividend

  for (let bit = BCH_CODE_BITS - 1; bit >= BCH_DATA_BITS; bit -= 1) {
    if ((dividend & (1 << bit)) === 0) continue
    dividend ^= BCH_GENERATOR << (bit - (BCH_CODE_BITS - BCH_DATA_BITS))
  }
  return message | dividend
}

function decodeWord(received: number): number {
  let bestValue = -1
  let bestDistance = BCH_CODE_BITS + 1

  CODEBOOK.forEach((codeword, value) => {
    const distance = popCount(received ^ codeword)
    if (distance >= bestDistance) return
    bestValue = value
    bestDistance = distance
  })

  if (bestDistance > BCH_MAX_ERRORS) {
    throw new Error("隐水印纠错失败，图像损伤超出 network-v1 范围。")
  }
  return bestValue
}

function popCount(value: number): number {
  let remaining = value
  let count = 0
  while (remaining !== 0) {
    remaining &= remaining - 1
    count += 1
  }
  return count
}

export function bitsToNumber(bits: readonly number[]): number {
  return bits.reduce((value, bit) => (value << 1) | bit, 0)
}

export function numberToBits(value: number, length: number): number[] {
  return Array.from({ length }, (_, index) =>
    (value >> (length - index - 1)) & 1,
  )
}
