import type { WatermarkFont, WatermarkSettings } from "./types"

type VariableWeightAxis = {
  min: number
  max: number
  step: number
}

type WatermarkFontMeta = {
  label: string
  family: string
  variableWeight?: VariableWeightAxis
  supportsItalic: boolean
  supportsLigatures: boolean
}

export const watermarkFonts: Record<WatermarkFont, WatermarkFontMeta> = {
  sans: {
    label: "Noto Sans SC",
    family: `"Noto Sans SC Variable", "Noto Sans SC", "Noto Sans CJK SC", sans-serif`,
    variableWeight: { min: 100, max: 900, step: 1 },
    supportsItalic: false,
    supportsLigatures: false,
  },
  serif: {
    label: "Noto Serif SC",
    family: `"Noto Serif SC Variable", "Noto Serif SC", "Noto Serif CJK SC", serif`,
    variableWeight: { min: 200, max: 900, step: 1 },
    supportsItalic: false,
    supportsLigatures: false,
  },
  mono: {
    label: "Source Code Pro",
    family: `"Source Code Pro Variable", "Source Code Pro", "Noto Sans Mono", ui-monospace, monospace`,
    variableWeight: { min: 200, max: 900, step: 1 },
    supportsItalic: true,
    supportsLigatures: false,
  },
  mapleMono: {
    label: "Maple Mono",
    family: `"Maple Mono", "Source Code Pro", ui-monospace, monospace`,
    supportsItalic: true,
    supportsLigatures: true,
  },
}

export const watermarkFontOptions = Object.entries(watermarkFonts).map(([value, meta]) => ({
  value: value as WatermarkFont,
  label: meta.label,
}))

export function getWatermarkFontMeta(font: WatermarkFont) {
  return watermarkFonts[font]
}

export function getWatermarkFontFamily(font: WatermarkFont) {
  return getWatermarkFontMeta(font).family
}

export function getResolvedFontWeight(settings: WatermarkSettings, fallbackWeight: number) {
  const axis = getWatermarkFontMeta(settings.watermarkFont).variableWeight

  if (!axis) {
    return fallbackWeight
  }

  return Math.min(axis.max, Math.max(axis.min, settings.watermarkFontWeight))
}

export function getWatermarkFontStyle(settings: WatermarkSettings) {
  const meta = getWatermarkFontMeta(settings.watermarkFont)

  return meta.supportsItalic && settings.watermarkFontItalic ? "italic" : "normal"
}

export function getWatermarkFontFeatureSettings(settings: WatermarkSettings) {
  return shouldDisableWatermarkLigatures(settings) ? '"liga" 0, "calt" 0' : "normal"
}

export function shouldDisableWatermarkLigatures(settings: WatermarkSettings) {
  const meta = getWatermarkFontMeta(settings.watermarkFont)

  return meta.supportsLigatures && !settings.watermarkFontLigatures
}