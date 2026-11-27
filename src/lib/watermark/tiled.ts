import { getWatermarkFont } from "./fonts"
import type { WatermarkFont } from "./types"

export type TiledMarkerOptions = Readonly<{
  text: string
  opacity: number
  scale: number
  font: WatermarkFont
  fontWeight: number
  color: string
}>

// The reference uses 11px text with a minimum 95×70px tile at a 700px short side.
export async function drawTiledMarker(
  context: CanvasRenderingContext2D,
  width: number,
  height: number,
  options: TiledMarkerOptions,
  shouldDraw: () => boolean = () => true,
): Promise<void> {
  const text = options.text.trim().replace(/\s*\n\s*/g, " ")
  if (!text) throw new Error("标记信息不能为空。")
  const size = Math.max(1, Math.min(width, height) * 11 / 700 * options.scale)
  const font = getWatermarkFont(options.font)
  const loaded = await document.fonts.load(`${options.fontWeight} ${size}px "${font.loadFamily}"`, text)
  if (loaded.length === 0) throw new Error(`字体 ${font.loadFamily} 加载失败，请检查字体 CDN 或网络连接。`)

  if (!shouldDraw()) return
  context.save()
  context.font = `${options.fontWeight} ${size}px ${font.family}`
  const metrics = context.measureText(text)
  const padding = size * 8 / 11
  const textWidth = metrics.width + padding
  const textHeight = (metrics.actualBoundingBoxAscent + metrics.actualBoundingBoxDescent || size) + padding
  const angle = -Math.PI / 6
  const cos = Math.abs(Math.cos(angle))
  const sin = Math.abs(Math.sin(angle))
  const tileWidth = Math.max(size * 95 / 11, textWidth * cos + textHeight * sin)
  const tileHeight = Math.max(size * 70 / 11, textWidth * sin + textHeight * cos)
  context.globalAlpha = options.opacity
  context.fillStyle = options.color
  context.textAlign = "center"
  context.textBaseline = "middle"
  for (let top = 0; top < height; top += tileHeight) {
    for (let left = 0; left < width; left += tileWidth) {
      context.save()
      context.translate(left + tileWidth / 2, top + tileHeight / 2)
      context.rotate(angle)
      context.fillText(text, 0, 0)
      context.restore()
    }
  }
  context.restore()
}
