import type { WatermarkSettings } from "./types"

export const defaultWatermarkSettings: WatermarkSettings = Object.freeze({
  markText: "",
  autoWrap: false,
  includeProof: false,
  workStatement: "",
  markerOpacity: 0.24,
  markerScale: 1,
  markerFont: "sans",
  markerFontWeight: 600,
  exportQuality: 0.9,
  exportFormat: "image/png",
  requireTimestamp: false,
})
