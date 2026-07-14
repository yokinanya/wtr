import { decodeBch, encodeBch } from "./bch"
import { bitsToBytes, bytesToBits, concatBytes, toArrayBuffer } from "./bytes"
import {
  AUTH_TAG_BYTES,
  ENCODED_FRAME_BITS,
  FRAME_BYTES,
  FRAME_HEADER,
  HKDF_INFO,
} from "./constants"

const textEncoder = new TextEncoder()

export type WatermarkFrame = Readonly<{
  assetId: Uint8Array
  perAssetKey: Uint8Array
  bits: readonly number[]
}>

export async function createFrame(masterKey: Uint8Array): Promise<WatermarkFrame> {
  assertMasterKey(masterKey)
  const assetId = crypto.getRandomValues(new Uint8Array(16))
  const perAssetKey = await deriveAssetKey(masterKey, assetId)
  const authenticated = concatBytes(Uint8Array.of(FRAME_HEADER), assetId)
  const tag = (await signHmac(perAssetKey, authenticated)).slice(0, AUTH_TAG_BYTES)
  const bits = encodeBch(bytesToBits(concatBytes(authenticated, tag)))

  if (bits.length !== ENCODED_FRAME_BITS) {
    throw new Error("隐水印帧长度与 network-v1 配置不一致。")
  }
  return { assetId, perAssetKey, bits }
}

export async function verifyFrame(
  encodedBits: readonly number[],
  perAssetKey: Uint8Array,
): Promise<Uint8Array> {
  const decoded = decodeBch(encodedBits).slice(0, FRAME_BYTES * 8)
  const frame = bitsToBytes(decoded)

  if (frame[0] !== FRAME_HEADER) throw new Error("隐水印版本或配置不受支持。")

  const authenticated = frame.slice(0, 17)
  const expected = (await signHmac(perAssetKey, authenticated)).slice(0, AUTH_TAG_BYTES)
  const actual = frame.slice(17)
  if (!constantTimeEqual(expected, actual)) throw new Error("隐水印 HMAC 验证失败。")
  return frame.slice(1, 17)
}

export async function deriveAssetKey(
  masterKey: Uint8Array,
  assetId: Uint8Array,
): Promise<Uint8Array> {
  assertMasterKey(masterKey)
  if (assetId.length !== 16) throw new Error("作品标识必须为 128 位。")
  const key = await crypto.subtle.importKey("raw", toArrayBuffer(masterKey), "HKDF", false, ["deriveBits"])
  const bits = await crypto.subtle.deriveBits(
    { name: "HKDF", hash: "SHA-256", salt: toArrayBuffer(assetId), info: textEncoder.encode(HKDF_INFO) },
    key,
    256,
  )
  return new Uint8Array(bits)
}

async function signHmac(keyBytes: Uint8Array, data: Uint8Array): Promise<Uint8Array> {
  const key = await crypto.subtle.importKey(
    "raw",
    toArrayBuffer(keyBytes),
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign"],
  )
  return new Uint8Array(await crypto.subtle.sign("HMAC", key, toArrayBuffer(data)))
}

function constantTimeEqual(left: Uint8Array, right: Uint8Array): boolean {
  if (left.length !== right.length) return false
  let difference = 0
  left.forEach((value, index) => { difference |= value ^ right[index] })
  return difference === 0
}

function assertMasterKey(masterKey: Uint8Array): void {
  if (masterKey.length !== 32) throw new Error("水印主密钥必须为 256 位。")
}
