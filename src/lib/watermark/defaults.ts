import type { WatermarkSettings } from "./types"

export const defaultWatermarkSettings: WatermarkSettings = Object.freeze({
  markerKind: "text",
  markText: "",
  autoWrap: false,
  markerOpacity: 0.24,
  markerScale: 1,
  markerFont: "sans",
  markerFontWeight: 600,
  markerColor: "#f8fafc",
  autoMarkerColor: true,
  exportQuality: 0.9,
  exportFormat: "image/png",
})
