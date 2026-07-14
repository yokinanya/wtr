import { canonicalJson } from "./canonical"
import { base64ToBytes, bytesToBase64, bytesToHex, toArrayBuffer } from "../watermark/bytes"
import { SIGNATURE_HASH } from "../watermark/constants"

export async function sha256(data: Blob | Uint8Array | string): Promise<Uint8Array> {
  const bytes = await toBytes(data)
  return new Uint8Array(await crypto.subtle.digest("SHA-256", toArrayBuffer(bytes)))
}

export async function signCanonical(
  value: unknown,
  privateKey: CryptoKey,
): Promise<string> {
  const bytes = new TextEncoder().encode(canonicalJson(value))
  const signature = await crypto.subtle.sign(
    { name: "ECDSA", hash: SIGNATURE_HASH }, privateKey, bytes,
  )
  return bytesToBase64(new Uint8Array(signature))
}

export async function verifyCanonical(
  value: unknown,
  signature: string,
  publicKey: CryptoKey,
): Promise<boolean> {
  const bytes = new TextEncoder().encode(canonicalJson(value))
  return crypto.subtle.verify(
    { name: "ECDSA", hash: SIGNATURE_HASH }, publicKey,
    toArrayBuffer(base64ToBytes(signature)), bytes,
  )
}

export async function exportPublicIdentity(publicKey: CryptoKey): Promise<Readonly<{
  jwk: JsonWebKey
  fingerprint: string
}>> {
  const jwk = await crypto.subtle.exportKey("jwk", publicKey)
  const digest = await sha256(canonicalJson(jwk))
  return { jwk, fingerprint: bytesToHex(digest) }
}

async function toBytes(data: Blob | Uint8Array | string): Promise<Uint8Array> {
  if (data instanceof Blob) return new Uint8Array(await data.arrayBuffer())
  if (typeof data === "string") return new TextEncoder().encode(data)
  return data
}
