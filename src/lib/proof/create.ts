import { canonicalJson } from "./canonical"
import { exportPublicIdentity, sha256, signCanonical } from "./crypto"
import { requestTimestamp } from "./timestamp-client"
import { bytesToHex } from "../watermark/bytes"
import type { ExportFormat, WatermarkFont, WatermarkProof } from "../watermark/types"

type ProofInput = Readonly<{
  source: Blob
  output: Blob
  assetId: Uint8Array
  width: number
  height: number
  markText: string
  autoWrap: boolean
  markerFont: WatermarkFont
  markerFontWeight: number
  workStatement: string
  exportFormat: ExportFormat
  perceptualFingerprint: string
  signingKey: CryptoKeyPair
  requireTimestamp: boolean
  signal?: AbortSignal
}>

export async function createProof(input: ProofInput): Promise<Readonly<{
  proof: WatermarkProof
}>> {
  const publicIdentity = await exportPublicIdentity(input.signingKey.publicKey)
  const unsigned = {
    schema: "wtr-proof-v1" as const,
    assetId: bytesToHex(input.assetId),
    algorithm: "dct-qim-bch-network-v1" as const,
    source: {
      sha256: bytesToHex(await sha256(input.source)),
      perceptualFingerprint: input.perceptualFingerprint,
    },
    output: {
      sha256: bytesToHex(await sha256(input.output)),
      width: input.width,
      height: input.height,
      format: input.exportFormat,
    },
    marking: {
      text: input.markText, autoWrap: input.autoWrap,
      font: input.markerFont, fontWeight: input.markerFontWeight,
    },
    work: { statement: input.workStatement },
    publicKeyFingerprint: publicIdentity.fingerprint,
    signedAt: new Date().toISOString(),
  }
  const signature = await signCanonical(unsigned, input.signingKey.privateKey)
  const signed = { ...unsigned, signature }
  const timestampToken = input.requireTimestamp
    ? await requestTimestamp(canonicalJson(signed), input.signal)
    : undefined
  return { proof: { ...signed, timestampToken } }
}
