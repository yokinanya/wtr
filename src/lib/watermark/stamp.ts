import { MARKER_MARGIN_RATIO, STAMP_MAX_HEIGHT_RATIO, STAMP_MAX_WIDTH_RATIO } from "./constants"
import type { MarkerOverride, MarkerPlacement, StampAsset } from "./types"

export const MAX_STAMP_BYTES = 2 * 1024 * 1024
const PNG_SIGNATURE = Object.freeze([137, 80, 78, 71, 13, 10, 26, 10])
const PNG_HEADER_BYTES = 24

const ALLOWED_ELEMENTS = new Set([
  "svg", "g", "defs", "symbol", "use", "path", "rect", "circle", "ellipse", "line",
  "polyline", "polygon", "linearGradient", "radialGradient", "stop", "clipPath", "mask",
  "title", "desc",
])
const ALLOWED_ATTRIBUTES = new Set([
  "xmlns", "xmlns:xlink", "id", "viewBox", "preserveAspectRatio", "x", "y", "x1", "y1",
  "x2", "y2", "cx", "cy", "r", "rx", "ry", "width", "height", "d", "points", "transform",
  "fill", "fill-opacity", "fill-rule", "stroke", "stroke-width", "stroke-opacity",
  "stroke-linecap", "stroke-linejoin", "stroke-miterlimit", "stroke-dasharray",
  "stroke-dashoffset", "opacity", "clip-path", "clip-rule", "mask", "offset", "stop-color",
  "stop-opacity", "gradientUnits", "gradientTransform", "spreadMethod", "href", "xlink:href", "style",
])
const ALLOWED_STYLE_PROPERTIES = new Set([
  "fill", "fill-opacity", "fill-rule", "stroke", "stroke-width", "stroke-opacity", "stroke-linecap",
  "stroke-linejoin", "stroke-miterlimit", "stroke-dasharray", "stroke-dashoffset", "opacity",
  "clip-path", "clip-rule", "mask", "stop-color", "stop-opacity",
])
const EXTERNAL_VALUE_PATTERN = /(?:javascript:|data:|https?:|file:|\\\\)/i
const URL_PATTERN = /url\(([^)]+)\)/gi
const LENGTH_PATTERN = /^\s*(\d+(?:\.\d+)?)\s*(?:px)?\s*$/i

type StampDrawOptions = Readonly<{
  stamp: StampAsset
  opacity: number
  scale: number
  placement: MarkerPlacement
  override?: MarkerOverride
}>

export async function parseStampFile(file: File): Promise<Omit<StampAsset, "previewUrl">> {
  if (file.size > MAX_STAMP_BYTES) throw new Error("水印图案不能超过 2 MiB。")
  const hasSvgName = file.name.toLowerCase().endsWith(".svg")
  if (file.type === "image/svg+xml" || hasSvgName) {
    const { content, aspectRatio } = sanitizeSvg(await file.text())
    return {
      name: file.name,
      format: "svg",
      blob: new Blob([content], { type: "image/svg+xml" }),
      aspectRatio,
    }
  }
  const hasPngName = file.name.toLowerCase().endsWith(".png")
  if (file.type === "image/png" || hasPngName) return parsePngStamp(file)
  throw new Error("请选择 SVG 或 PNG 格式的水印图案。")
}

async function parsePngStamp(file: File): Promise<Omit<StampAsset, "previewUrl">> {
  const bytes = new Uint8Array(await file.arrayBuffer())
  if (bytes.length < PNG_HEADER_BYTES || !PNG_SIGNATURE.every((value, index) => bytes[index] === value)) {
    throw new Error("PNG Logo 文件签名无效。")
  }
  if (String.fromCharCode(...bytes.slice(12, 16)) !== "IHDR") throw new Error("PNG Logo 缺少 IHDR 头。")
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength)
  const width = view.getUint32(16)
  const height = view.getUint32(20)
  if (width === 0 || height === 0) throw new Error("PNG Logo 尺寸无效。")
  return { name: file.name, format: "png", blob: file.slice(0, file.size, "image/png"), aspectRatio: width / height }
}

export function sanitizeSvg(source: string): Readonly<{ content: string; aspectRatio: number }> {
  if (/<!DOCTYPE|<!ENTITY/i.test(source)) throw new Error("SVG 印章不能包含 DOCTYPE 或实体声明。")
  const document = new DOMParser().parseFromString(source, "image/svg+xml")
  if (document.querySelector("parsererror")) throw new Error("SVG XML 格式无效。")
  const root = document.documentElement
  if (root.localName !== "svg" || root.namespaceURI !== "http://www.w3.org/2000/svg") {
    throw new Error("文件根节点必须是 SVG。")
  }
  validateTree(root)
  const viewBox = resolveViewBox(root)
  root.setAttribute("viewBox", viewBox.join(" "))
  root.setAttribute("width", String(viewBox[2]))
  root.setAttribute("height", String(viewBox[3]))
  return { content: new XMLSerializer().serializeToString(root), aspectRatio: viewBox[2] / viewBox[3] }
}

function validateTree(root: Element): void {
  for (const element of [root, ...root.querySelectorAll("*")]) {
    if (!ALLOWED_ELEMENTS.has(element.localName)) {
      throw new Error(`SVG 印章包含不支持的 <${element.localName}> 元素。`)
    }
    for (const attribute of Array.from(element.attributes)) validateAttribute(attribute)
  }
}

function validateAttribute(attribute: Attr): void {
  const name = attribute.name
  if (name.toLowerCase().startsWith("on") || !ALLOWED_ATTRIBUTES.has(name)) {
    throw new Error(`SVG 印章包含不支持的 ${name} 属性。`)
  }
  const isNamespace = name === "xmlns" || name === "xmlns:xlink"
  if (!isNamespace && EXTERNAL_VALUE_PATTERN.test(attribute.value)) {
    throw new Error("SVG 印章不能引用外部资源。")
  }
  if ((name === "href" || name === "xlink:href") && !attribute.value.startsWith("#")) {
    throw new Error("SVG 印章只能使用内部片段引用。")
  }
  validateUrlReferences(attribute.value)
  if (name === "style") validateStyle(attribute.value)
}

function validateUrlReferences(value: string): void {
  for (const match of value.matchAll(URL_PATTERN)) {
    const reference = match[1].trim().replace(/^['"]|['"]$/g, "")
    if (!reference.startsWith("#")) throw new Error("SVG 印章只能使用内部 url() 引用。")
  }
}

function validateStyle(value: string): void {
  for (const declaration of value.split(";")) {
    if (!declaration.trim()) continue
    const separator = declaration.indexOf(":")
    const property = separator < 0 ? "" : declaration.slice(0, separator).trim()
    if (!ALLOWED_STYLE_PROPERTIES.has(property)) throw new Error(`SVG 印章样式 ${property || declaration} 不受支持。`)
  }
}

function resolveViewBox(root: Element): readonly [number, number, number, number] {
  const raw = root.getAttribute("viewBox")?.trim().split(/[\s,]+/).map(Number)
  if (raw?.length === 4 && raw.every(Number.isFinite) && raw[2] > 0 && raw[3] > 0) {
    return raw as unknown as readonly [number, number, number, number]
  }
  const width = parseLength(root.getAttribute("width"))
  const height = parseLength(root.getAttribute("height"))
  if (!width || !height) throw new Error("SVG 印章需要有效的 viewBox 或正数像素宽高。")
  return [0, 0, width, height]
}

function parseLength(value: string | null): number | undefined {
  const match = value?.match(LENGTH_PATTERN)
  const parsed = match ? Number(match[1]) : 0
  return parsed > 0 ? parsed : undefined
}

export function getStampDimensions(width: number, height: number, aspectRatio: number, scale: number) {
  const automaticHeight = Math.min(
    height * STAMP_MAX_HEIGHT_RATIO,
    width * STAMP_MAX_WIDTH_RATIO / aspectRatio,
  )
  const stampHeight = automaticHeight * scale
  return { width: stampHeight * aspectRatio, height: stampHeight }
}

export function getStampFrame(
  canvas: Readonly<{ width: number; height: number }>,
  options: Pick<StampDrawOptions, "stamp" | "scale" | "placement" | "override">,
) {
  const scale = options.override?.scale ?? options.scale
  const size = getStampDimensions(canvas.width, canvas.height, options.stamp.aspectRatio, scale)
  const margin = Math.min(canvas.width, canvas.height) * MARKER_MARGIN_RATIO
  const requestedX = (options.override?.x ?? options.placement.x) * canvas.width
  const requestedY = (options.override?.y ?? options.placement.y) * canvas.height
  const x = Math.min(canvas.width - margin - size.width / 2, Math.max(margin + size.width / 2, requestedX))
  const y = Math.min(canvas.height - margin - size.height / 2, Math.max(margin + size.height / 2, requestedY))
  return { x, y, ...size }
}

export async function drawVisibleStamp(context: CanvasRenderingContext2D, options: StampDrawOptions) {
  const image = await loadStampImage(options.stamp.blob)
  const frame = getStampFrame(context.canvas, options)
  context.save()
  context.globalAlpha = options.override?.opacity ?? options.opacity
  if (options.stamp.format === "png") {
    context.drawImage(image, frame.x - frame.width / 2, frame.y - frame.height / 2, frame.width, frame.height)
  } else {
    context.drawImage(tintStamp(image, frame, options.placement.color),
      frame.x - frame.width / 2, frame.y - frame.height / 2, frame.width, frame.height)
  }
  context.restore()
}

function tintStamp(
  image: HTMLImageElement,
  frame: Readonly<{ width: number; height: number }>,
  color: string,
): HTMLCanvasElement {
  const buffer = document.createElement("canvas")
  buffer.width = Math.max(1, Math.ceil(frame.width))
  buffer.height = Math.max(1, Math.ceil(frame.height))
  const bufferContext = buffer.getContext("2d")
  if (!bufferContext) throw new Error("当前浏览器无法创建 SVG 印章画布。")
  bufferContext.drawImage(image, 0, 0, buffer.width, buffer.height)
  bufferContext.globalCompositeOperation = "source-in"
  bufferContext.fillStyle = color
  bufferContext.fillRect(0, 0, buffer.width, buffer.height)
  return buffer
}

async function loadStampImage(blob: Blob): Promise<HTMLImageElement> {
  const url = URL.createObjectURL(blob)
  try {
    const image = new Image()
    image.src = url
    await image.decode()
    return image
  } finally {
    URL.revokeObjectURL(url)
  }
}
