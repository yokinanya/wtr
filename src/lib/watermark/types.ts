export type ExportFormat = "image/png" | "image/webp"
export type WatermarkFont = "sans" | "serif" | "mono" | "maple" | "misans" | "wenkai"

export type MarkerPlacement = Readonly<{
  x: number
  y: number
  color: "#111827" | "#f8fafc"
}>

export type MarkerOverride = Readonly<{
  x: number
  y: number
  scale: number
  opacity: number
}>

export type WatermarkSettings = Readonly<{
  markText: string
  autoWrap: boolean
  includeProof: boolean
  workStatement: string
  markerOpacity: number
  markerScale: number
  markerFont: WatermarkFont
  markerFontWeight: number
  exportQuality: number
  exportFormat: ExportFormat
  requireTimestamp: boolean
}>

export type JobStatus = "ready" | "processing" | "done" | "error"

export type ImageJob = Readonly<{
  id: string
  file: File
  name: string
  previewUrl: string
  width: number
  height: number
  status: JobStatus
  markerPlacement: MarkerPlacement
  markerOverride?: MarkerOverride
  outputUrl?: string
  outputName?: string
  proofUrl?: string
  proofName?: string
  error?: string
}>

export type RenderRequest = Readonly<{
  file: File
  settings: WatermarkSettings
  masterKey?: Uint8Array
  signingKey?: CryptoKeyPair
  markerPlacement: MarkerPlacement
  markerOverride?: MarkerOverride
}>

export type RenderedImage = Readonly<{
  blob: Blob
  proof?: WatermarkProof
  width: number
  height: number
  fileName: string
}>

export type WatermarkProof = Readonly<{
  schema: "wtr-proof-v1"
  assetId: string
  algorithm: "dct-qim-bch-network-v1"
  source: Readonly<{
    sha256: string
    perceptualFingerprint: string
  }>
  output: Readonly<{
    sha256: string
    width: number
    height: number
    format: ExportFormat
  }>
  marking: Readonly<{
    text: string
    autoWrap: boolean
    font: WatermarkFont
    fontWeight: number
  }>
  work: Readonly<{
    statement: string
  }>
  publicKeyFingerprint: string
  signature: string
  signedAt: string
  timestampToken?: string
}>
