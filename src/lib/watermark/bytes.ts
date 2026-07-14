export function bytesToBits(bytes: Uint8Array): number[] {
  return Array.from(bytes).flatMap((byte) =>
    Array.from({ length: 8 }, (_, index) => (byte >> (7 - index)) & 1),
  )
}

export function bitsToBytes(bits: readonly number[]): Uint8Array {
  if (bits.length % 8 !== 0) throw new Error("位序列无法转换为完整字节。")
  return Uint8Array.from(
    Array.from({ length: bits.length / 8 }, (_, byteIndex) =>
      bits.slice(byteIndex * 8, byteIndex * 8 + 8)
        .reduce((value, bit) => (value << 1) | bit, 0),
    ),
  )
}

export function bytesToBase64(bytes: Uint8Array): string {
  let binary = ""
  bytes.forEach((byte) => { binary += String.fromCharCode(byte) })
  return btoa(binary)
}

export function base64ToBytes(value: string): Uint8Array {
  return Uint8Array.from(atob(value), (character) => character.charCodeAt(0))
}

export function bytesToHex(bytes: Uint8Array): string {
  return Array.from(bytes, (byte) => byte.toString(16).padStart(2, "0")).join("")
}

export function hexToBytes(value: string): Uint8Array {
  if (value.length % 2 !== 0 || !/^[a-f0-9]+$/.test(value)) {
    throw new Error("十六进制字符串格式无效。")
  }
  return Uint8Array.from(
    Array.from({ length: value.length / 2 }, (_, index) =>
      Number.parseInt(value.slice(index * 2, index * 2 + 2), 16),
    ),
  )
}

export function concatBytes(...parts: readonly Uint8Array[]): Uint8Array {
  const result = new Uint8Array(parts.reduce((sum, part) => sum + part.length, 0))
  let offset = 0
  parts.forEach((part) => {
    result.set(part, offset)
    offset += part.length
  })
  return result
}

export function toArrayBuffer(bytes: Uint8Array): ArrayBuffer {
  const copy = new Uint8Array(bytes.byteLength)
  copy.set(bytes)
  return copy.buffer
}
