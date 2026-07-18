import {
  MARKER_BASE_RATIO,
  MARKER_MARGIN_RATIO,
  MARKER_MAX_SIZE,
  MARKER_MIN_SIZE,
} from "./constants"
import { getWatermarkFont } from "./fonts"
import type { MarkerOverride, MarkerPlacement, WatermarkFont, WatermarkSettings } from "./types"

type MarkerOptions = Readonly<{
  text: string
  autoWrap: boolean
  opacity: number
  scale: number
  font: WatermarkFont
  fontWeight: number
  color: string
  placement: MarkerPlacement
  override?: MarkerOverride
}>

export async function measureMarkerFootprint(
  width: number,
  height: number,
  settings: Pick<WatermarkSettings, "markText" | "autoWrap" | "markerScale" | "markerFont" | "markerFontWeight">,
) {
  const markerText = settings.markText.trim()
  if (!markerText) throw new Error("请先填写标记信息。")
  const canvas = document.createElement("canvas")
  const context = canvas.getContext("2d")
  if (!context) throw new Error("浏览器无法创建文字测量画布。")
  const size = getMarkerSize(width, height, settings.markerScale)
  const font = getWatermarkFont(settings.markerFont)
  await loadMarkerFont(font.loadFamily, settings.markerFontWeight, size)
  context.font = `${settings.markerFontWeight} ${size}px ${font.family}`
  const maxWidth = width * (1 - MARKER_MARGIN_RATIO * 2)
  const lines = resolveLines(context, { text: markerText, maxWidth, autoWrap: settings.autoWrap })
  const widest = Math.max(...lines.map((line) => context.measureText(line).width))
  return {
    widthRatio: Math.min(1, widest / width),
    heightRatio: Math.min(1, size * 1.3 * lines.length / height),
  }
}

export async function drawVisibleMarker(
  context: CanvasRenderingContext2D | OffscreenCanvasRenderingContext2D,
  options: MarkerOptions,
): Promise<void> {
  const markerText = options.text.trim()
  if (!markerText) throw new Error("标记信息不能为空。")

  const canvas = context.canvas
  const scale = options.override?.scale ?? options.scale
  const size = getMarkerSize(canvas.width, canvas.height, scale)
  const font = getWatermarkFont(options.font)
  await loadMarkerFont(font.loadFamily, options.fontWeight, size)
  const x = (options.override?.x ?? options.placement.x) * canvas.width
  const y = (options.override?.y ?? options.placement.y) * canvas.height

  context.save()
  context.font = `${options.fontWeight} ${size}px ${font.family}`
  context.textAlign = "center"
  context.textBaseline = "middle"
  context.globalAlpha = options.override?.opacity ?? options.opacity
  context.fillStyle = options.color
  const maxWidth = canvas.width * (1 - MARKER_MARGIN_RATIO * 2)
  const lines = resolveLines(context, { text: markerText, maxWidth, autoWrap: options.autoWrap })
  drawMarkerLines(context, { lines, x, y, size })
  context.restore()
}

async function loadMarkerFont(family: string, weight: number, size: number): Promise<void> {
  const loaded = await document.fonts.load(`${weight} ${size}px "${family}"`, "A")
  if (loaded.length === 0) {
    throw new Error(`字体 ${family} 加载失败，请检查字体 CDN 或网络连接。`)
  }
}

function resolveLines(
  context: CanvasRenderingContext2D | OffscreenCanvasRenderingContext2D,
  options: Readonly<{ text: string; maxWidth: number; autoWrap: boolean }>,
): string[] {
  const manualLines = options.text.split(/\r?\n/)
  if (options.autoWrap) {
    return manualLines.flatMap((line) => wrapLine(context, line, options.maxWidth))
  }
  if (manualLines.some((line) => context.measureText(line).width > options.maxWidth)) {
    throw new Error("标记信息超出画布宽度，请开启自动换行或缩短文本。")
  }
  return manualLines
}

function wrapLine(
  context: CanvasRenderingContext2D | OffscreenCanvasRenderingContext2D,
  line: string,
  maxWidth: number,
): string[] {
  if (!line) return [""]
  const result: string[] = []
  let current = ""
  Array.from(line).forEach((character) => {
    const candidate = current + character
    if (current && context.measureText(candidate).width > maxWidth) {
      result.push(current)
      current = character
      return
    }
    current = candidate
  })
  result.push(current)
  return result
}

function drawMarkerLines(
  context: CanvasRenderingContext2D | OffscreenCanvasRenderingContext2D,
  options: Readonly<{ lines: readonly string[]; x: number; y: number; size: number }>,
): void {
  const margin = Math.min(context.canvas.width, context.canvas.height) * MARKER_MARGIN_RATIO
  const widest = Math.max(...options.lines.map((line) => context.measureText(line).width))
  const halfWidth = widest / 2
  const lineHeight = options.size * 1.3
  const halfHeight = lineHeight * options.lines.length / 2
  if (halfHeight * 2 > context.canvas.height - margin * 2) {
    throw new Error("自动换行后的标记信息超出画布高度，请缩短文本或减小字号。")
  }
  const x = Math.min(context.canvas.width - margin - halfWidth, Math.max(margin + halfWidth, options.x))
  const y = Math.min(context.canvas.height - margin - halfHeight, Math.max(margin + halfHeight, options.y))
  options.lines.forEach((line, index) => {
    const lineY = y + (index - (options.lines.length - 1) / 2) * lineHeight
    context.fillText(line, x, lineY)
  })
}

export function getMarkerSize(width: number, height: number, scale: number): number {
  const natural = Math.min(width, height) * MARKER_BASE_RATIO
  const automaticSize = Math.min(MARKER_MAX_SIZE, Math.max(MARKER_MIN_SIZE, natural))
  return Math.round(automaticSize * scale)
}
