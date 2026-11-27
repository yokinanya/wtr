import { drawVisibleMarker } from "./marker"
import { drawTiledMarker } from "./tiled"
import { drawVisibleStamp } from "./stamp"
import type { EncodedExportFormat, ExportFormat, RenderedImage, RenderRequest } from "./types"

type RenderState = Readonly<{
  canvas: HTMLCanvasElement
  context: CanvasRenderingContext2D
  width: number
  height: number
}>

export async function renderWatermarkedImage(request: RenderRequest): Promise<RenderedImage> {
  validateRequest(request)
  const state = await prepareCanvas(request.file)
  await drawMarker(state.context, request)
  const exportFormat = resolveExportFormat(request.file.type, request.settings.exportFormat)
  const blob = await canvasToBlob(
    state.canvas,
    exportFormat,
    request.settings.exportQuality,
  )
  return {
    blob,
    width: state.width,
    height: state.height,
    fileName: buildOutputName(request.file.name, exportFormat),
  }
}

async function drawMarker(context: CanvasRenderingContext2D, request: RenderRequest) {
  const common = {
    opacity: request.settings.markerOpacity,
    scale: request.settings.markerScale,
    placement: request.markerPlacement,
    override: request.markerOverride,
  }
  if (request.settings.markerKind === "stamp") {
    if (!request.stamp) throw new Error("请先选择有效的 SVG 或 PNG 水印图案。")
    await drawVisibleStamp(context, { ...common, stamp: request.stamp })
    return
  }
  if (request.settings.markerKind === "tiled") {
    await drawTiledMarker(context, context.canvas.width, context.canvas.height, {
      text: request.settings.markText, opacity: request.markerOverride?.opacity ?? common.opacity,
      scale: request.markerOverride?.scale ?? common.scale, font: request.settings.markerFont,
      fontWeight: request.settings.markerFontWeight,
      color: request.settings.autoMarkerColor ? request.markerPlacement.color : request.settings.markerColor,
    })
    return
  }
  await drawVisibleMarker(context, {
    ...common,
    text: request.settings.markText,
    autoWrap: request.settings.autoWrap,
    font: request.settings.markerFont,
    fontWeight: request.settings.markerFontWeight,
    color: request.settings.autoMarkerColor ? request.markerPlacement.color : request.settings.markerColor,
  })
}

async function prepareCanvas(file: File): Promise<RenderState> {
  const bitmap = await createImageBitmap(file)
  const canvas = document.createElement("canvas")
  canvas.width = bitmap.width
  canvas.height = bitmap.height
  const context = canvas.getContext("2d", { willReadFrequently: true })
  if (!context) {
    bitmap.close()
    throw new Error("当前浏览器无法创建 Canvas 画布。")
  }
  context.drawImage(bitmap, 0, 0, canvas.width, canvas.height)
  bitmap.close()
  return { canvas, context, width: canvas.width, height: canvas.height }
}

function canvasToBlob(canvas: HTMLCanvasElement, format: EncodedExportFormat, quality: number) {
  return new Promise<Blob>((resolve, reject) => {
    const outputCanvas = format === "image/jpeg" ? flattenCanvas(canvas) : canvas
    const outputQuality = format === "image/png" ? undefined : quality
    outputCanvas.toBlob((blob) => {
      if (blob) resolve(blob)
      else reject(new Error("图片导出失败，请检查输出尺寸和浏览器内存。"))
    }, format, outputQuality)
  })
}

function flattenCanvas(source: HTMLCanvasElement): HTMLCanvasElement {
  const canvas = document.createElement("canvas")
  canvas.width = source.width
  canvas.height = source.height
  const context = canvas.getContext("2d")
  if (!context) throw new Error("当前浏览器无法创建 JPEG 导出画布。")
  context.fillStyle = "#ffffff"
  context.fillRect(0, 0, canvas.width, canvas.height)
  context.drawImage(source, 0, 0)
  return canvas
}

function validateRequest(request: RenderRequest): void {
  if (request.settings.markerKind !== "stamp" && !request.settings.markText.trim()) {
    throw new Error("请先填写标记信息。")
  }
  if (request.settings.markerKind === "stamp" && !request.stamp) {
    throw new Error("请先选择有效的 SVG 或 PNG 水印图案。")
  }
}

export function resolveExportFormat(fileType: string, requested: ExportFormat): EncodedExportFormat {
  if (requested !== "original") return requested
  if (fileType === "image/png" || fileType === "image/jpeg" || fileType === "image/webp") return fileType
  throw new Error("无法识别源图片格式，请手动选择导出格式。")
}

export function buildOutputName(fileName: string, format: EncodedExportFormat): string {
  const extension = format === "image/png" ? "png" : format === "image/jpeg" ? "jpg" : "webp"
  const baseName = fileName.replace(/\.[^.]+$/, "") || "watermarked"
  return `${baseName}-watermarked.${extension}`
}
