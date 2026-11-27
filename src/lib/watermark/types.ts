export type ExportFormat = "original" | "image/png" | "image/jpeg" | "image/webp"
export type EncodedExportFormat = Exclude<ExportFormat, "original">
export type WatermarkFont = "sans" | "serif" | "mono" | "maple" | "misans" | "wenkai"
export type MarkerKind = "text" | "tiled" | "stamp"

export type StampAsset = Readonly<{
  name: string
  format: "svg" | "png"
  blob: Blob
  aspectRatio: number
  previewUrl: string
}>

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
  markerKind: MarkerKind
  markText: string
  autoWrap: boolean
  markerOpacity: number
  markerScale: number
  markerFont: WatermarkFont
  markerFontWeight: number
  markerColor: string
  autoMarkerColor: boolean
  exportQuality: number
  exportFormat: ExportFormat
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
  error?: string
}>

export type RenderRequest = Readonly<{
  file: File
  settings: WatermarkSettings
  stamp?: StampAsset
  markerPlacement: MarkerPlacement
  markerOverride?: MarkerOverride
}>

export type RenderedImage = Readonly<{
  blob: Blob
  width: number
  height: number
  fileName: string
}>
