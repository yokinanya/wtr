export type ExportFormat = "image/jpeg" | "image/png" | "image/webp"
export type WatermarkKind = "text" | "image"
export type WatermarkMode = "tiled" | "lowerText"
export type WatermarkFont = "sans" | "serif" | "mono" | "mapleMono"
export type WatermarkColorMode = "auto" | "manual"
export type ImageWatermark = "sampleBlack" | "sampleWhite" | "samplePink" | "sampleBlue"

export type WatermarkSettings = {
  watermarkKind: WatermarkKind
  watermarkMode: WatermarkMode
  imageWatermark: ImageWatermark
  lowerTextLine1: string
  lowerTextLine2: string
  watermarkColorMode: WatermarkColorMode
  watermarkColor: string
  watermarkFont: WatermarkFont
  watermarkFontWeight: number
  watermarkFontItalic: boolean
  watermarkFontLigatures: boolean
  watermarkOpacity: number
  watermarkSize: number
  watermarkDensity: number
  watermarkAngle: number
  maxOutputSize: number
  exportQuality: number
  exportFormat: ExportFormat
}

export type ImageJob = {
  id: string
  file: File
  name: string
  previewUrl: string
  width: number
  height: number
  status: "ready" | "processing" | "done" | "error"
  outputUrl?: string
  outputName?: string
  error?: string
}

export type RenderedImage = {
  blob: Blob
  width: number
  height: number
  fileName: string
}