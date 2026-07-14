import { canonicalJson } from "./canonical"
import { sha256 } from "./crypto"
import { importIdentity, verifyPublicKeyFile, type AuthorProfile } from "./identity"
import { verifyTimestamp } from "./timestamp-client"
import { base64ToBytes, bytesToHex, hexToBytes, toArrayBuffer } from "../watermark/bytes"
import { createPerceptualFingerprint } from "../watermark/fingerprint"
import { deriveAssetKey } from "../watermark/frame"
import { isWatermarkFont, isWatermarkFontWeight } from "../watermark/fonts"
import { extractRobustWatermark } from "../watermark/robust"
import type { WatermarkProof } from "../watermark/types"

const FINGERPRINT_MIN_SIMILARITY = 0.88
const ASSET_ID_PATTERN = /^[a-f0-9]{32}$/

export type CheckStatus = "valid" | "invalid" | "skipped"
export type CheckResult = Readonly<{ status: CheckStatus; detail: string }>
export type ProofSummary = Readonly<{
  assetId: string
  algorithm: WatermarkProof["algorithm"]
  signedAt: string
  publicKeyFingerprint: string
  sourceSha256: string
  output: WatermarkProof["output"]
  marking: WatermarkProof["marking"]
  workStatement: string
  hasTimestamp: boolean
}>
export type VerificationReport = Readonly<{
  author: AuthorProfile
  proof: ProofSummary
  hiddenWatermark: CheckResult
  signature: CheckResult
  timestamp: CheckResult
  outputHash: CheckResult
  fingerprint: CheckResult
}>

type VerificationInput = Readonly<{
  imageFile: File,
  proofText: string,
  publicKeyText: string,
  privateKeyText?: string,
}>

export async function verifyEvidence(input: VerificationInput): Promise<VerificationReport> {
  const proof = parseProof(input.proofText)
  const publicFile = await verifyPublicKeyFile(input.publicKeyText)
  const keyFingerprint = await fingerprintPublicKey(publicFile.publicKeyJwk)
  assertProofOwner(proof, keyFingerprint)
  const image = await readAtProofSize(input.imageFile, proof)
  const [hiddenWatermark, signature, timestamp, outputHash, fingerprint] = await Promise.all([
    checkOptionalHiddenWatermark(image, proof, input.privateKeyText, keyFingerprint),
    checkSignature(proof, publicFile.publicKeyJwk),
    checkTimestamp(proof),
    checkOutputHash(input.imageFile, proof),
    checkFingerprint(image, proof),
  ])
  return {
    author: publicFile.profile,
    proof: summarizeProof(proof),
    hiddenWatermark, signature, timestamp, outputHash, fingerprint,
  }
}

function summarizeProof(proof: WatermarkProof): ProofSummary {
  return {
    assetId: proof.assetId,
    algorithm: proof.algorithm,
    signedAt: proof.signedAt,
    publicKeyFingerprint: proof.publicKeyFingerprint,
    sourceSha256: proof.source.sha256,
    output: proof.output,
    marking: proof.marking,
    workStatement: proof.work.statement,
    hasTimestamp: Boolean(proof.timestampToken),
  }
}

async function checkOptionalHiddenWatermark(
  image: ImageData,
  proof: WatermarkProof,
  privateKeyText: string | undefined,
  publicFingerprint: string,
): Promise<CheckResult> {
  if (!privateKeyText) return skipped("未提供作者私钥，未执行隐水印检测。")
  const identity = await importIdentity(privateKeyText)
  const privateFingerprint = await fingerprintPublicKey(identity.publicKeyJwk)
  if (privateFingerprint !== publicFingerprint) throw new Error("私钥与公开验证使用的公钥不匹配。")
  return checkHiddenWatermark(image, proof, identity.masterKey)
}

async function checkHiddenWatermark(
  image: ImageData,
  proof: WatermarkProof,
  masterKey: Uint8Array,
): Promise<CheckResult> {
  try {
    const detectionKey = await deriveAssetKey(masterKey, hexToBytes(proof.assetId))
    const assetId = await extractRobustWatermark(image, detectionKey)
    const actual = bytesToHex(assetId)
    return result(actual === proof.assetId, actual === proof.assetId
      ? "BCH 解码与 HMAC 均通过。" : "水印 assetId 与证明不一致。")
  } catch (error) {
    return result(false, message(error))
  }
}

async function checkSignature(proof: WatermarkProof, publicKeyJwk: JsonWebKey): Promise<CheckResult> {
  try {
    const signature = proof.signature
    const unsigned = omitFields(proof, new Set(["signature", "timestampToken"]))
    const key = await crypto.subtle.importKey(
      "jwk", publicKeyJwk,
      { name: "ECDSA", namedCurve: "P-256" }, false, ["verify"],
    )
    const valid = await crypto.subtle.verify(
      { name: "ECDSA", hash: "SHA-256" }, key,
      toArrayBuffer(base64ToBytes(signature)),
      new TextEncoder().encode(canonicalJson(unsigned)),
    )
    return result(valid, valid ? "WebCrypto ECDSA P-256 签名有效。" : "证明签名无效。")
  } catch (error) {
    return result(false, message(error))
  }
}

async function checkTimestamp(proof: WatermarkProof): Promise<CheckResult> {
  if (!proof.timestampToken) return skipped("证明未包含 RFC 3161 时间戳，未执行可信时间校验。")
  try {
    const signed = omitFields(proof, new Set(["timestampToken"]))
    await verifyTimestamp(canonicalJson(signed), proof.timestampToken)
    return result(true, "TSA 摘要、签名与受信证书链均有效。")
  } catch (error) {
    return result(false, message(error))
  }
}

async function checkOutputHash(file: File, proof: WatermarkProof): Promise<CheckResult> {
  const actual = bytesToHex(await sha256(file))
  const valid = actual === proof.output.sha256
  return result(valid, valid ? "文件与原始导出逐字节一致。" : "文件已被重新编码或修改。")
}

async function checkFingerprint(image: ImageData, proof: WatermarkProof): Promise<CheckResult> {
  const actual = createPerceptualFingerprint(image)
  const similarity = fingerprintSimilarity(actual, proof.source.perceptualFingerprint)
  const valid = similarity >= FINGERPRINT_MIN_SIMILARITY
  return result(valid, `感知指纹相似度 ${(similarity * 100).toFixed(1)}%。`)
}

async function readAtProofSize(file: File, proof: WatermarkProof): Promise<ImageData> {
  const bitmap = await createImageBitmap(file)
  const canvas = new OffscreenCanvas(proof.output.width, proof.output.height)
  const context = canvas.getContext("2d", { willReadFrequently: true })
  if (!context) {
    bitmap.close()
    throw new Error("浏览器无法创建验证画布。")
  }
  context.drawImage(bitmap, 0, 0, proof.output.width, proof.output.height)
  bitmap.close()
  return context.getImageData(0, 0, proof.output.width, proof.output.height)
}

function fingerprintSimilarity(left: string, right: string): number {
  if (left.length !== right.length || !/^[a-f0-9]+$/.test(left + right)) return 0
  let different = 0
  for (let index = 0; index < left.length; index += 1) {
    const value = Number.parseInt(left[index], 16) ^ Number.parseInt(right[index], 16)
    different += value.toString(2).replaceAll("0", "").length
  }
  return 1 - different / (left.length * 4)
}

function parseProof(text: string): WatermarkProof {
  const value: unknown = JSON.parse(text)
  const proof = value as Partial<WatermarkProof> | null
  if (!hasProofEnvelope(proof) || !hasProofSections(proof)) {
    throw new Error("公开证明格式或必需字段无效。")
  }
  return proof as WatermarkProof
}

function hasProofEnvelope(proof: Partial<WatermarkProof> | null): boolean {
  return Boolean(proof && proof.schema === "wtr-proof-v1"
    && proof.algorithm === "dct-qim-bch-network-v1"
    && proof.assetId && ASSET_ID_PATTERN.test(proof.assetId)
    && proof.signature && proof.publicKeyFingerprint)
}

function hasProofSections(proof: Partial<WatermarkProof> | null): boolean {
  if (!proof) return false
  return hasSourceSection(proof.source) && hasOutputSection(proof.output)
    && hasMarkingSection(proof.marking) && hasWorkSection(proof.work)
}

function hasSourceSection(source: WatermarkProof["source"] | undefined): boolean {
  return Boolean(source?.sha256) && Boolean(source?.perceptualFingerprint)
}

function hasOutputSection(output: WatermarkProof["output"] | undefined): boolean {
  return Boolean(output?.sha256) && Boolean(output?.width) && Boolean(output?.height)
}

function hasMarkingSection(marking: WatermarkProof["marking"] | undefined): boolean {
  if (!marking || typeof marking.text !== "string" || !isWatermarkFont(marking.font)) return false
  return typeof marking.autoWrap === "boolean" && isWatermarkFontWeight(marking.font, marking.fontWeight)
}

function hasWorkSection(work: WatermarkProof["work"] | undefined): boolean {
  return Boolean(work) && typeof work?.statement === "string"
}

function assertProofOwner(proof: WatermarkProof, fingerprint: string): void {
  if (proof.publicKeyFingerprint !== fingerprint) {
    throw new Error("导入的公钥不属于该公开证明的作者。")
  }
}

async function fingerprintPublicKey(publicKeyJwk: JsonWebKey): Promise<string> {
  return bytesToHex(await sha256(canonicalJson(publicKeyJwk)))
}

function result(valid: boolean, detail: string): CheckResult {
  return { status: valid ? "valid" : "invalid", detail }
}

function skipped(detail: string): CheckResult { return { status: "skipped", detail } }
function message(error: unknown): string { return error instanceof Error ? error.message : String(error) }

function omitFields(value: object, fields: ReadonlySet<string>): Record<string, unknown> {
  return Object.fromEntries(Object.entries(value).filter(([key]) => !fields.has(key)))
}
