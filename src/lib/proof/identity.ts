import { base64ToBytes, bytesToBase64, concatBytes, toArrayBuffer } from "../watermark/bytes"
import { SIGNATURE_CURVE } from "../watermark/constants"
import { sha256, signCanonical, verifyCanonical } from "./crypto"

const DERIVATION_DOMAIN = new TextEncoder().encode("wtr/private-key/master-v1")
const KEY_TEST_MESSAGE = new TextEncoder().encode("wtr-key-pair-check-v1")
const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/
export const AUTHOR_CREATOR_MAX_LENGTH = 120
export const AUTHOR_EMAIL_MAX_LENGTH = 254

export type AuthorProfile = Readonly<{ creator: string; email: string }>

export type WatermarkIdentity = Readonly<{
  masterKey: Uint8Array
  signingKey: CryptoKeyPair
  publicKeyJwk: JsonWebKey
  profile: AuthorProfile
  profileSignature: string
}>

export type PrivateKeyFile = Readonly<{
  schema: "wtr-private-key-v2"
  privateKeyPkcs8: string
  publicKeyJwk: JsonWebKey
  profile: AuthorProfile
  profileSignature: string
}>

export type PublicKeyFile = Readonly<{
  schema: "wtr-public-key-v2"
  publicKeyJwk: JsonWebKey
  profile: AuthorProfile
  profileSignature: string
}>

type IdentityMaterial = Readonly<{
  privateKeyBytes: Uint8Array
  publicKeyJwk: JsonWebKey
  profile: AuthorProfile
  profileSignature: string
}>

type ProfileSignatureInput = Readonly<{
  publicKey: CryptoKey
  publicKeyJwk: JsonWebKey
  profile: AuthorProfile
  signature: string
}>

export async function generateIdentity(profile: AuthorProfile): Promise<Readonly<{
  identity: WatermarkIdentity
  privateFile: PrivateKeyFile
}>> {
  const normalized = normalizeProfile(profile)
  const pair = await crypto.subtle.generateKey(
    { name: "ECDSA", namedCurve: SIGNATURE_CURVE }, true, ["sign", "verify"],
  )
  const privateKey = new Uint8Array(await crypto.subtle.exportKey("pkcs8", pair.privateKey))
  const publicKeyJwk = await crypto.subtle.exportKey("jwk", pair.publicKey)
  const profileSignature = await signCanonical(publicPayload(publicKeyJwk, normalized), pair.privateKey)
  const identity = await buildIdentity({
    privateKeyBytes: privateKey, publicKeyJwk, profile: normalized, profileSignature,
  })
  return { identity, privateFile: privateKeyFile(identity, privateKey) }
}

export async function importIdentity(serialized: string): Promise<WatermarkIdentity> {
  const value: unknown = JSON.parse(serialized)
  assertPrivateKeyFile(value)
  return buildIdentity({
    privateKeyBytes: base64ToBytes(value.privateKeyPkcs8), publicKeyJwk: value.publicKeyJwk,
    profile: normalizeProfile(value.profile), profileSignature: value.profileSignature,
  })
}

export async function verifyPublicKeyFile(serialized: string): Promise<PublicKeyFile> {
  const value: unknown = JSON.parse(serialized)
  assertPublicKeyFile(value)
  const profile = normalizeProfile(value.profile)
  const key = await importPublicKey(value.publicKeyJwk)
  await assertProfileSignature({
    publicKey: key, publicKeyJwk: value.publicKeyJwk, profile, signature: value.profileSignature,
  })
  return { ...value, profile }
}

export function publicKeyFile(identity: WatermarkIdentity): PublicKeyFile {
  return {
    schema: "wtr-public-key-v2", publicKeyJwk: identity.publicKeyJwk,
    profile: identity.profile, profileSignature: identity.profileSignature,
  }
}

async function buildIdentity(input: IdentityMaterial): Promise<WatermarkIdentity> {
  const algorithm = { name: "ECDSA", namedCurve: SIGNATURE_CURVE }
  const privateKey = await crypto.subtle.importKey(
    "pkcs8", toArrayBuffer(input.privateKeyBytes), algorithm, false, ["sign"],
  )
  const publicKey = await importPublicKey(input.publicKeyJwk)
  await assertMatchingPair(privateKey, publicKey)
  await assertProfileSignature({
    publicKey, publicKeyJwk: input.publicKeyJwk,
    profile: input.profile, signature: input.profileSignature,
  })
  const masterKey = await sha256(concatBytes(DERIVATION_DOMAIN, input.privateKeyBytes))
  return { masterKey, signingKey: { privateKey, publicKey }, publicKeyJwk: input.publicKeyJwk,
    profile: input.profile, profileSignature: input.profileSignature }
}

async function importPublicKey(jwk: JsonWebKey): Promise<CryptoKey> {
  return crypto.subtle.importKey(
    "jwk", jwk, { name: "ECDSA", namedCurve: SIGNATURE_CURVE }, true, ["verify"],
  )
}

async function assertMatchingPair(privateKey: CryptoKey, publicKey: CryptoKey): Promise<void> {
  const signature = await crypto.subtle.sign(
    { name: "ECDSA", hash: "SHA-256" }, privateKey, KEY_TEST_MESSAGE,
  )
  const valid = await crypto.subtle.verify(
    { name: "ECDSA", hash: "SHA-256" }, publicKey, signature, KEY_TEST_MESSAGE,
  )
  if (!valid) throw new Error("私钥文件中的公钥与私钥不匹配。")
}

async function assertProfileSignature(input: ProfileSignatureInput): Promise<void> {
  const valid = await verifyCanonical(
    publicPayload(input.publicKeyJwk, input.profile), input.signature, input.publicKey,
  )
  if (!valid) throw new Error("作者档案自签名无效。")
}

function normalizeProfile(profile: AuthorProfile): AuthorProfile {
  const creator = profile.creator.trim()
  const email = profile.email.trim()
  if (!creator || creator.length > AUTHOR_CREATOR_MAX_LENGTH) throw new Error("制作者名称必须为 1–120 个字符。")
  if (email.length > AUTHOR_EMAIL_MAX_LENGTH || (email && !EMAIL_PATTERN.test(email))) {
    throw new Error("联系邮箱格式无效。")
  }
  return Object.freeze({ creator, email })
}

function publicPayload(publicKeyJwk: JsonWebKey, profile: AuthorProfile) {
  return { schema: "wtr-public-key-v2" as const, publicKeyJwk, profile }
}

function privateKeyFile(identity: WatermarkIdentity, privateKey: Uint8Array): PrivateKeyFile {
  return {
    schema: "wtr-private-key-v2", privateKeyPkcs8: bytesToBase64(privateKey),
    publicKeyJwk: identity.publicKeyJwk, profile: identity.profile,
    profileSignature: identity.profileSignature,
  }
}

function assertPrivateKeyFile(value: unknown): asserts value is PrivateKeyFile {
  const file = value as Partial<PrivateKeyFile> | null
  if (!file || file.schema !== "wtr-private-key-v2" || typeof file.privateKeyPkcs8 !== "string"
    || !file.publicKeyJwk || !file.profile || typeof file.profileSignature !== "string") {
    throw new Error("私钥文件格式或必需字段无效。")
  }
}

function assertPublicKeyFile(value: unknown): asserts value is PublicKeyFile {
  const file = value as Partial<PublicKeyFile> | null
  if (!file || file.schema !== "wtr-public-key-v2" || !file.publicKeyJwk
    || !file.profile || typeof file.profileSignature !== "string") {
    throw new Error("公钥文件格式或必需字段无效。")
  }
}
