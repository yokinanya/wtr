import { createProof } from "../proof/create"
import { createPerceptualFingerprint } from "./fingerprint"
import { drawVisibleMarker } from "./marker"
import type { ExportFormat, RenderedImage, RenderRequest } from "./types"
import { embedInWorker } from "./worker-client"

type RenderState = Readonly<{
  canvas: HTMLCanvasElement
  context: CanvasRenderingContext2D
  width: number
  height: number
}>

type ProofRenderInput = Readonly<{
  request: RenderRequest
  state: RenderState
  blob: Blob
  assetId?: Uint8Array
  perceptualFingerprint?: string
}>

export async function renderWatermarkedImage(
  request: RenderRequest,
  signal?: AbortSignal,
): Promise<RenderedImage> {
  validateRequest(request)
  const state = await prepareCanvas(request.file)
  const perceptualFingerprint = request.settings.includeProof
    ? createPerceptualFingerprint(state.context.getImageData(0, 0, state.width, state.height))
    : undefined
  await drawVisibleMarker(state.context, {
    text: request.settings.markText,
    autoWrap: request.settings.autoWrap,
    opacity: request.settings.markerOpacity,
    scale: request.settings.markerScale,
    font: request.settings.markerFont,
    fontWeight: request.settings.markerFontWeight,
    placement: request.markerPlacement,
    override: request.markerOverride,
  })
  const assetId = await embedOptionalHiddenWatermark(state, request, signal)
  const blob = await canvasToBlob(state.canvas, request.settings.exportFormat, request.settings.exportQuality)
  const proof = await createOptionalProof({ request, state, blob, assetId, perceptualFingerprint }, signal)
  return {
    blob, proof,
    width: state.width,
    height: state.height,
    fileName: buildOutputName(request.file.name, request.settings.exportFormat),
  }
}

async function embedOptionalHiddenWatermark(
  state: RenderState,
  request: RenderRequest,
  signal?: AbortSignal,
): Promise<Uint8Array | undefined> {
  if (!request.settings.includeProof) return undefined
  if (!request.masterKey) throw new Error("来源证明缺少水印主密钥。")
  const pixels = state.context.getImageData(0, 0, state.width, state.height)
  const embedded = await embedInWorker(pixels, request.masterKey, signal)
  state.context.putImageData(embedded.image, 0, 0)
  return embedded.assetId
}

async function createOptionalProof(input: ProofRenderInput, signal?: AbortSignal) {
  if (!input.request.settings.includeProof) return undefined
  if (!input.assetId || !input.perceptualFingerprint || !input.request.signingKey) {
    throw new Error("来源证明材料不完整。")
  }
  return (await createProof({
    source: input.request.file, output: input.blob, assetId: input.assetId,
    width: input.state.width, height: input.state.height,
    markText: input.request.settings.markText.trim(), autoWrap: input.request.settings.autoWrap,
    markerFont: input.request.settings.markerFont,
    markerFontWeight: input.request.settings.markerFontWeight,
    workStatement: input.request.settings.workStatement.trim(),
    exportFormat: input.request.settings.exportFormat,
    perceptualFingerprint: input.perceptualFingerprint,
    signingKey: input.request.signingKey,
    requireTimestamp: input.request.settings.requireTimestamp, signal,
  })).proof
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
  if (!request.settings.markText.trim()) throw new Error("请先填写标记信息。")
  if (!request.settings.includeProof) return
  if (request.masterKey?.length !== 32) throw new Error("水印主密钥无效。")
  if (!request.signingKey) throw new Error("来源证明缺少签名密钥。")
}

function buildOutputName(fileName: string, format: ExportFormat): string {
  const extension = format === "image/png" ? "png" : "webp"
  const baseName = fileName.replace(/\.[^.]+$/, "") || "watermarked"
  return `${baseName}-watermarked.${extension}`
}
