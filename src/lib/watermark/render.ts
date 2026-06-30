import {
  getResolvedFontWeight,
  getWatermarkFontFamily,
  getWatermarkFontStyle,
  shouldDisableWatermarkLigatures,
} from "./fonts"
import { normalizeImageWatermarkAlpha } from "./image-alpha"
import { getImageWatermarkSrc } from "./image-watermarks"
import type { RenderedImage, WatermarkSettings } from "./types"

export async function renderWatermarkedImage(
  file: File,
  settings: WatermarkSettings,
): Promise<RenderedImage> {
  const bitmap = await createImageBitmap(file)
  const { width, height } = getOutputSize(
    bitmap.width,
    bitmap.height,
    settings.maxOutputSize,
  )
  const canvas = document.createElement("canvas")
  const context = canvas.getContext("2d", { willReadFrequently: true })

  if (!context) {
    bitmap.close()
    throw new Error("当前浏览器无法创建 Canvas 画布。")
  }

  canvas.width = width
  canvas.height = height

  context.fillStyle = "#ffffff"
  context.fillRect(0, 0, width, height)
  context.drawImage(bitmap, 0, 0, width, height)

  if (settings.watermarkKind === "image") {
    await drawImageWatermark(context, width, height, settings)
  } else {
    const watermarkColor = resolveWatermarkColor(context, width, height, settings)

    if (settings.watermarkMode === "tiled") {
      drawTiledWatermark(context, width, height, settings, watermarkColor)
    } else {
      drawLowerTextWatermark(context, width, height, settings, watermarkColor)
    }
  }

  bitmap.close()

  const blob = await canvasToBlob(
    canvas,
    settings.exportFormat,
    settings.exportQuality,
  )

  return {
    blob,
    width,
    height,
    fileName: buildOutputName(file.name, settings.exportFormat),
  }
}

export async function readImageSize(file: File) {
  const bitmap = await createImageBitmap(file)
  const size = { width: bitmap.width, height: bitmap.height }
  bitmap.close()
  return size
}

function getOutputSize(
  sourceWidth: number,
  sourceHeight: number,
  maxOutputSize: number,
) {
  if (maxOutputSize <= 0) {
    return {
      width: sourceWidth,
      height: sourceHeight,
    }
  }

  const longestSide = Math.max(sourceWidth, sourceHeight)
  const scale = Math.min(1, maxOutputSize / longestSide)
  const imageWidth = Math.max(1, Math.round(sourceWidth * scale))
  const imageHeight = Math.max(1, Math.round(sourceHeight * scale))

  return {
    width: imageWidth,
    height: imageHeight,
  }
}

async function drawImageWatermark(
  context: CanvasRenderingContext2D,
  width: number,
  height: number,
  settings: WatermarkSettings,
) {
  const response = await fetch(getImageWatermarkSrc(settings.imageWatermark))

  if (!response.ok) {
    throw new Error("图片水印加载失败，请刷新页面后重试。")
  }

  const blob = await response.blob()
  const watermarkBitmap = await createImageBitmap(blob)
  const watermarkCanvas = normalizeImageWatermarkAlpha(watermarkBitmap)
  const source = getCoverSourceRect(
    watermarkCanvas.width,
    watermarkCanvas.height,
    width,
    height,
  )

  context.save()
  context.globalAlpha = settings.watermarkOpacity
  context.drawImage(
    watermarkCanvas,
    source.x,
    source.y,
    source.width,
    source.height,
    0,
    0,
    width,
    height,
  )
  context.restore()

  watermarkBitmap.close()
}

function getCoverSourceRect(
  sourceWidth: number,
  sourceHeight: number,
  targetWidth: number,
  targetHeight: number,
) {
  const sourceRatio = sourceWidth / sourceHeight
  const targetRatio = targetWidth / targetHeight

  if (sourceRatio > targetRatio) {
    const width = sourceHeight * targetRatio

    return {
      x: (sourceWidth - width) / 2,
      y: 0,
      width,
      height: sourceHeight,
    }
  }

  const height = sourceWidth / targetRatio

  return {
    x: 0,
    y: (sourceHeight - height) / 2,
    width: sourceWidth,
    height,
  }
}

function drawTiledWatermark(
  context: CanvasRenderingContext2D,
  width: number,
  height: number,
  settings: WatermarkSettings,
  watermarkColor: string,
) {
  const text = [settings.lowerTextLine1, settings.lowerTextLine2].filter(Boolean).join(" · ")

  if (!text) {
    return
  }

  context.save()
  context.globalAlpha = settings.watermarkOpacity
  context.fillStyle = watermarkColor
  const fontSize = getTiledTextSize(context, text, width, height, settings)
  context.font = getCanvasFont(settings, 600, fontSize)
  context.textAlign = "center"
  context.textBaseline = "middle"

  const metrics = context.measureText(text)
  const textWidth = metrics.width
  const radians = (settings.watermarkAngle * Math.PI) / 180
  const horizontalSpacing = Math.max(fontSize * 4, settings.watermarkDensity)
  const verticalSpacing = Math.max(
    fontSize * 2.2,
    settings.watermarkDensity * 0.55,
  )
  const diagonal = Math.hypot(width, height)
  const columns = Math.max(1, Math.ceil((diagonal * 2 + textWidth) / horizontalSpacing))
  const rows = Math.max(1, Math.ceil((diagonal * 2) / verticalSpacing))
  const startX = width / 2 - ((columns - 1) * horizontalSpacing) / 2
  const startY = height / 2 - ((rows - 1) * verticalSpacing) / 2

  for (let row = 0; row < rows; row += 1) {
    for (let column = 0; column < columns; column += 1) {
      const offsetX = row % 2 === 0 ? 0 : horizontalSpacing / 2
      const x = startX + column * horizontalSpacing - offsetX
      const y = startY + row * verticalSpacing

      context.save()
      context.translate(x, y)
      context.rotate(radians)
      fillWatermarkText(context, text, 0, 0, settings)
      context.restore()
    }
  }

  context.restore()
}

function drawLowerTextWatermark(
  context: CanvasRenderingContext2D,
  width: number,
  height: number,
  settings: WatermarkSettings,
  watermarkColor: string,
) {
  const lines = [settings.lowerTextLine1, settings.lowerTextLine2].filter(Boolean)

  if (lines.length === 0) {
    return
  }

  const baseSize = getLowerTextSize(context, lines, width, height, settings)
  const lineHeight = baseSize * 1.45
  const centerY = height * 0.72

  context.save()
  context.globalAlpha = settings.watermarkOpacity
  context.fillStyle = watermarkColor
  context.textAlign = "center"
  context.textBaseline = "middle"

  lines.forEach((line, index) => {
    const y = centerY + (index - (lines.length - 1) / 2) * lineHeight
    context.font = getCanvasFont(settings, index === 0 ? 700 : 600, baseSize)
    fillWatermarkText(context, line, width / 2, y, settings)
  })

  context.restore()
}

function getLowerTextSize(
  context: CanvasRenderingContext2D,
  lines: string[],
  width: number,
  height: number,
  settings: WatermarkSettings,
) {
  const maxWidth = width * 0.72
  const preferredSize = settings.watermarkSize
  let size = preferredSize

  while (size > 12) {
    context.font = getCanvasFont(settings, 700, size)
    const widestLine = Math.max(...lines.map((line) => context.measureText(line).width))

    if (widestLine <= maxWidth) {
      return size
    }

    size -= 1
  }

  return size
}

function getTiledTextSize(
  context: CanvasRenderingContext2D,
  text: string,
  width: number,
  height: number,
  settings: WatermarkSettings,
) {
  const maxTextWidth = Math.min(width, height) * 0.52
  const preferredSize = settings.watermarkSize
  let size = preferredSize

  while (size > 10) {
    context.font = getCanvasFont(settings, 600, size)

    if (context.measureText(text).width <= maxTextWidth) {
      return size
    }

    size -= 1
  }

  return size
}
function getCanvasFont(settings: WatermarkSettings, weight: number, size: number) {
  const style = getWatermarkFontStyle(settings) === "italic" ? "italic " : ""
  const resolvedWeight = getResolvedFontWeight(settings, weight)

  return `${style}${resolvedWeight} ${size}px ${getWatermarkFontFamily(settings.watermarkFont)}`
}

function fillWatermarkText(
  context: CanvasRenderingContext2D,
  text: string,
  x: number,
  y: number,
  settings: WatermarkSettings,
) {
  if (!shouldDisableWatermarkLigatures(settings)) {
    context.fillText(text, x, y)
    return
  }

  const glyphs = Array.from(text)
  const totalWidth = glyphs.reduce((width, glyph) => width + context.measureText(glyph).width, 0)
  const startX = context.textAlign === "center" ? x - totalWidth / 2 : x
  let currentX = startX

  glyphs.forEach((glyph) => {
    const glyphWidth = context.measureText(glyph).width
    context.fillText(glyph, currentX + glyphWidth / 2, y)
    currentX += glyphWidth
  })
}

function resolveWatermarkColor(
  context: CanvasRenderingContext2D,
  width: number,
  height: number,
  settings: WatermarkSettings,
) {
  if (settings.watermarkColorMode === "manual") {
    return settings.watermarkColor
  }

  const region = settings.watermarkMode === "lowerText"
    ? { x: width * 0.14, y: height * 0.6, width: width * 0.72, height: height * 0.24 }
    : { x: 0, y: 0, width, height }
  const samples = getRegionSamples(context, region)

  return getBestWatermarkColor(samples, settings.watermarkMode)
}

function getRegionSamples(
  context: CanvasRenderingContext2D,
  region: { x: number; y: number; width: number; height: number },
) {
  const sampleCount = 7
  const samples: Array<{ red: number; green: number; blue: number; brightness: number }> = []

  for (let row = 1; row <= sampleCount; row += 1) {
    for (let column = 1; column <= sampleCount; column += 1) {
      const x = Math.min(
        context.canvas.width - 1,
        Math.max(0, Math.round(region.x + (region.width * column) / (sampleCount + 1))),
      )
      const y = Math.min(
        context.canvas.height - 1,
        Math.max(0, Math.round(region.y + (region.height * row) / (sampleCount + 1))),
      )
      const [red, green, blue] = context.getImageData(x, y, 1, 1).data
      samples.push({
        red,
        green,
        blue,
        brightness: getBrightness(red, green, blue),
      })
    }
  }

  return samples
}

function getBestWatermarkColor(
  samples: Array<{ red: number; green: number; blue: number; brightness: number }>,
  mode: WatermarkSettings["watermarkMode"],
) {
  const candidates = [
    { color: "#111827", red: 17, green: 24, blue: 39, chromatic: false },
    { color: "#f8fafc", red: 248, green: 250, blue: 252, chromatic: false },
    { color: "#be123c", red: 190, green: 18, blue: 60, chromatic: true },
    { color: "#1d4ed8", red: 29, green: 78, blue: 216, chromatic: true },
    { color: "#0f766e", red: 15, green: 118, blue: 110, chromatic: true },
  ]

  return candidates
    .map((candidate) => ({
      color: candidate.color,
      score: getCandidateScore(candidate, samples)
        + (mode === "lowerText" && candidate.chromatic ? 32 : 0),
    }))
    .toSorted((left, right) => right.score - left.score)[0]?.color ?? "#111827"
}

function getCandidateScore(
  candidate: { red: number; green: number; blue: number },
  samples: Array<{ red: number; green: number; blue: number; brightness: number }>,
) {
  const candidateBrightness = getBrightness(candidate.red, candidate.green, candidate.blue)
  const scores = samples.map((sample) => {
    const brightnessContrast = Math.abs(candidateBrightness - sample.brightness)
    const colorDistance = Math.hypot(
      candidate.red - sample.red,
      candidate.green - sample.green,
      candidate.blue - sample.blue,
    )

    return brightnessContrast * 0.65 + colorDistance * 0.35
  })
  const sortedScores = scores.toSorted((left, right) => left - right)
  const lowPercentile = sortedScores[Math.floor(sortedScores.length * 0.2)] ?? 0
  const average = scores.reduce((total, score) => total + score, 0) / scores.length

  return lowPercentile * 0.75 + average * 0.25
}

function getBrightness(red: number, green: number, blue: number) {
  return red * 0.299 + green * 0.587 + blue * 0.114
}

function canvasToBlob(
  canvas: HTMLCanvasElement,
  format: WatermarkSettings["exportFormat"],
  quality: number,
) {
  return new Promise<Blob>((resolve, reject) => {
    canvas.toBlob(
      (blob) => {
        if (blob) {
          resolve(blob)
          return
        }

        reject(new Error("图片导出失败，请尝试降低输出尺寸。"))
      },
      format,
      quality,
    )
  })
}

function buildOutputName(fileName: string, format: WatermarkSettings["exportFormat"]) {
  const extension = getExtension(format)
  const baseName = fileName.replace(/\.[^.]+$/, "") || "watermarked"

  return `${baseName}-preview.${extension}`
}

function getExtension(format: WatermarkSettings["exportFormat"]) {
  if (format === "image/png") {
    return "png"
  }

  if (format === "image/webp") {
    return "webp"
  }

  return "jpg"
}