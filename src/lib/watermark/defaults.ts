import type { WatermarkSettings } from "./types"

export const defaultCompressedMaxOutputSize = 1800

export const defaultWatermarkSettings: WatermarkSettings = {
  watermarkKind: "text",
  watermarkMode: "lowerText",
  imageWatermark: "sampleBlack",
  lowerTextLine1: "",
  lowerTextLine2: "",
  watermarkColorMode: "auto",
  watermarkColor: "#111827",
  watermarkFont: "sans",
  watermarkFontWeight: 600,
  watermarkFontItalic: false,
  watermarkFontLigatures: true,
  watermarkOpacity: 0.32,
  watermarkSize: 25,
  watermarkDensity: 220,
  watermarkAngle: -28,
  maxOutputSize: 0,
  exportQuality: 0.82,
  exportFormat: "image/jpeg",
}