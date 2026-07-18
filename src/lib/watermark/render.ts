import { drawVisibleMarker } from "./marker"
import { drawVisibleStamp } from "./stamp"
import type { ExportFormat, RenderedImage, RenderRequest } from "./types"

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
  const blob = await canvasToBlob(
    state.canvas,
    request.settings.exportFormat,
    request.settings.exportQuality,
  )
  return {
    blob,
    width: state.width,
    height: state.height,
    fileName: buildOutputName(request.file.name, request.settings.exportFormat),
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

function canvasToBlob(canvas: HTMLCanvasElement, format: ExportFormat, quality: number) {
  return new Promise<Blob>((resolve, reject) => {
    const outputQuality = format === "image/png" ? undefined : quality
    canvas.toBlob((blob) => {
      if (blob) resolve(blob)
      else reject(new Error("图片导出失败，请检查输出尺寸和浏览器内存。"))
    }, format, outputQuality)
  })
}

function validateRequest(request: RenderRequest): void {
  if (request.settings.markerKind === "text" && !request.settings.markText.trim()) {
    throw new Error("请先填写标记信息。")
  }
  if (request.settings.markerKind === "stamp" && !request.stamp) {
    throw new Error("请先选择有效的 SVG 或 PNG 水印图案。")
  }
}

function buildOutputName(fileName: string, format: ExportFormat): string {
  const extension = format === "image/png" ? "png" : "webp"
  const baseName = fileName.replace(/\.[^.]+$/, "") || "watermarked"
  return `${baseName}-watermarked.${extension}`
}
