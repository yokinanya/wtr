import type { WatermarkFont } from "./types"

type FontMeta = Readonly<{
  label: string
  family: string
  loadFamily: string
  minWeight: number
  maxWeight: number
  weightStep: number
  defaultWeight: number
}>

const FONT_WEIGHT_STEP = 100
const FONT_MIN_WEIGHT = 200
const FONT_MAX_WEIGHT = 900

export const watermarkFonts: Readonly<Record<WatermarkFont, FontMeta>> = Object.freeze({
  sans: {
    label: "Noto Sans SC",
    family: '"Noto Sans SC Variable", "Noto Sans SC", sans-serif',
    loadFamily: "Noto Sans SC Variable",
    minWeight: 100,
    maxWeight: FONT_MAX_WEIGHT,
    weightStep: FONT_WEIGHT_STEP,
    defaultWeight: 600,
  },
  serif: {
    label: "Noto Serif SC",
    family: '"Noto Serif SC Variable", "Noto Serif SC", serif',
    loadFamily: "Noto Serif SC Variable",
    minWeight: FONT_MIN_WEIGHT,
    maxWeight: FONT_MAX_WEIGHT,
    weightStep: FONT_WEIGHT_STEP,
    defaultWeight: 600,
  },
  mono: {
    label: "Source Code Pro",
    family: '"Source Code Pro Variable", "Source Code Pro", "Noto Sans SC Variable", monospace',
    loadFamily: "Source Code Pro Variable",
    minWeight: FONT_MIN_WEIGHT,
    maxWeight: FONT_MAX_WEIGHT,
    weightStep: FONT_WEIGHT_STEP,
    defaultWeight: 600,
  },
  maple: {
    label: "Maple Mono NF CN",
    family: '"Maple Mono NF CN", "Noto Sans SC Variable", monospace',
    loadFamily: "Maple Mono NF CN",
    minWeight: 400,
    maxWeight: 700,
    weightStep: 300,
    defaultWeight: 400,
  },
  misans: {
    label: "MiSans",
    family: '"MiSans", "Noto Sans SC Variable", sans-serif',
    loadFamily: "MiSans",
    minWeight: 380,
    maxWeight: 630,
    weightStep: 250,
    defaultWeight: 380,
  },
  wenkai: {
    label: "霞鹜文楷",
    family: '"LXGW WenKai", "Noto Serif SC Variable", serif',
    loadFamily: "LXGW WenKai",
    minWeight: 400,
    maxWeight: 700,
    weightStep: 300,
    defaultWeight: 400,
  },
})

export const watermarkFontOptions = Object.entries(watermarkFonts).map(([value, meta]) => ({
  value: value as WatermarkFont,
  label: meta.label,
}))

export function getWatermarkFont(font: WatermarkFont): FontMeta {
  return watermarkFonts[font]
}

export function isWatermarkFont(value: unknown): value is WatermarkFont {
  return typeof value === "string" && Object.hasOwn(watermarkFonts, value)
}

export function isWatermarkFontWeight(font: WatermarkFont, weight: unknown): weight is number {
  if (typeof weight !== "number" || !Number.isInteger(weight)) return false
  const meta = getWatermarkFont(font)
  return weight >= meta.minWeight && weight <= meta.maxWeight
    && (weight - meta.minWeight) % meta.weightStep === 0
}
