"use client"

import { useEffect, useRef, useState } from "react"
import { RefreshCw } from "lucide-react"

import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Label } from "@/components/ui/label"
import { Slider } from "@/components/ui/slider"
import { MARKER_MARGIN_RATIO } from "@/lib/watermark/constants"
import { getWatermarkFont } from "@/lib/watermark/fonts"
import { getMarkerSize } from "@/lib/watermark/marker"
import { fitPreviewSize, type PreviewSize } from "@/lib/watermark/preview"
import { drawTiledMarker } from "@/lib/watermark/tiled"
import { getStampFrame } from "@/lib/watermark/stamp"
import type { ImageJob, MarkerOverride, StampAsset, WatermarkSettings } from "@/lib/watermark/types"

type ImagePreviewProps = Readonly<{
  job?: ImageJob
  settings: WatermarkSettings
  stamp?: StampAsset
  onOverrideChange: (jobId: string, override?: MarkerOverride) => void
  onRecalculatePlacement: (jobId: string) => void
  onRecalculateColor: (jobId: string) => void
  isRecalculating: boolean
  isCalculatingColor: boolean
}>

export function ImagePreview({
  job, settings, stamp, onOverrideChange, onRecalculatePlacement, onRecalculateColor,
  isRecalculating, isCalculatingColor,
}: ImagePreviewProps) {
  return <section className="flex min-h-[520px] min-w-0 flex-col rounded-lg border bg-card p-4 shadow-sm xl:h-full xl:min-h-0 xl:overflow-hidden">
    <header className="flex flex-wrap items-center justify-between gap-3">
      <div><h2 className="text-lg font-semibold">逐图预览</h2>
        <p className="text-sm text-muted-foreground">{settings.markerKind === "tiled" ? "斜向平铺整张图片" : "输入后按内容选位，拖动后按位置配色"}</p></div>
      <Badge variant="secondary">像素仅在本地处理</Badge>
    </header>
    <div className="mt-4 flex min-h-[360px] flex-1 items-center justify-center overflow-hidden rounded-lg bg-[linear-gradient(45deg,rgba(0,0,0,.04)_25%,transparent_25%),linear-gradient(-45deg,rgba(0,0,0,.04)_25%,transparent_25%)] bg-[length:24px_24px] p-4 xl:min-h-0">
      {job ? <PreviewCanvas job={job} settings={settings} stamp={stamp} onOverrideChange={onOverrideChange}
        onRecalculatePlacement={onRecalculatePlacement} onRecalculateColor={onRecalculateColor}
        isRecalculating={isRecalculating} isCalculatingColor={isCalculatingColor} />
        : <p className="max-w-sm text-center text-sm text-muted-foreground">上传图片后会分析低干扰区域并显示可见标记。</p>}
    </div>
    {job ? <OverrideControls job={job} settings={settings} canRecalculate={settings.markerKind !== "stamp"
      ? Boolean(settings.markText.trim()) : Boolean(stamp)} isRecalculating={isRecalculating}
      isCalculatingColor={isCalculatingColor} autoMarkerColor={settings.autoMarkerColor}
      onRecalculate={onRecalculatePlacement} onRecalculateColor={onRecalculateColor}
      onChange={onOverrideChange} /> : null}
  </section>
}

function PreviewCanvas({ job, settings, stamp, onOverrideChange }: ImagePreviewProps & { job: ImageJob }) {
  const containerRef = useRef<HTMLDivElement>(null)
  const [previewSize, setPreviewSize] = useState<PreviewSize>()
  const imageWidth = job.width
  const imageHeight = job.height
  useEffect(() => {
    const container = containerRef.current
    if (!container) return
    const updateSize = () => setPreviewSize(fitPreviewSize({ width: imageWidth, height: imageHeight }, {
      width: container.clientWidth,
      height: container.clientHeight,
    }))
    updateSize()
    const observer = new ResizeObserver(updateSize)
    observer.observe(container)
    return () => observer.disconnect()
  }, [imageWidth, imageHeight])
  const marker = resolvePreviewMarker(job, settings)
  const handlePointer = (event: React.PointerEvent<HTMLButtonElement>) => {
    const bounds = event.currentTarget.parentElement?.getBoundingClientRect()
    if (!bounds) return
    const markerBounds = event.currentTarget.getBoundingClientRect()
    const margin = Math.min(bounds.width, bounds.height) * MARKER_MARGIN_RATIO
    event.currentTarget.setPointerCapture(event.pointerId)
    onOverrideChange(job.id, {
      x: clampMarkerCenter(event.clientX - bounds.left, bounds.width, markerBounds.width / 2 + margin),
      y: clampMarkerCenter(event.clientY - bounds.top, bounds.height, markerBounds.height / 2 + margin),
      opacity: marker.opacity,
      scale: marker.scale,
    })
  }
  return <div ref={containerRef} className="flex h-full w-full items-center justify-center overflow-hidden">
    <div className="relative inline-flex overflow-hidden rounded-lg border bg-background shadow-xl [container-type:inline-size]"
      style={previewSize}>
      <img src={job.outputUrl ?? job.previewUrl} alt={job.name} width={job.width} height={job.height}
        className="block h-full w-full object-contain" />
      <MarkerOverlay job={job} settings={settings} stamp={stamp} marker={marker} onPointer={handlePointer} />
    </div>
  </div>
}

function MarkerOverlay(props: Readonly<{
  job: ImageJob
  settings: WatermarkSettings
  stamp?: StampAsset
  marker: ReturnType<typeof resolvePreviewMarker>
  onPointer: (event: React.PointerEvent<HTMLButtonElement>) => void
}>) {
  if (props.job.outputUrl) return null
  if (props.settings.markerKind === "tiled") {
    return props.settings.markText.trim() ? <TiledOverlay {...props} /> : null
  }
  if (props.settings.markerKind === "stamp") {
    return props.stamp ? <StampOverlay {...props} stamp={props.stamp} /> : null
  }
  return props.settings.markText.trim() ? <TextOverlay {...props} /> : null
}

function TiledOverlay(props: Parameters<typeof MarkerOverlay>[0]) {
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const { job, settings, marker } = props
  useEffect(() => {
    const canvas = canvasRef.current
    if (!canvas) return
    let cancelled = false
    let generation = 0
    const render = async () => {
      const currentGeneration = ++generation
      const width = Math.max(1, Math.round(canvas.clientWidth * window.devicePixelRatio))
      const height = Math.max(1, Math.round(canvas.clientHeight * window.devicePixelRatio))
      canvas.width = width
      canvas.height = height
      const context = canvas.getContext("2d")
      if (!context) return
      context.scale(width / job.width, height / job.height)
      try {
        await drawTiledMarker(context, job.width, job.height, {
          text: settings.markText, opacity: marker.opacity, scale: marker.scale,
          font: settings.markerFont, fontWeight: settings.markerFontWeight,
          color: settings.autoMarkerColor ? job.markerPlacement.color : settings.markerColor,
        }, () => !cancelled && currentGeneration === generation)
      } catch (error) {
        if (!cancelled) console.error(error)
      }
    }
    void render()
    const observer = new ResizeObserver(() => { void render() })
    observer.observe(canvas)
    return () => { cancelled = true; observer.disconnect() }
  }, [job.width, job.height, job.markerPlacement.color, settings.markText, settings.markerFont,
    settings.markerFontWeight, settings.autoMarkerColor, settings.markerColor, marker.opacity, marker.scale])
  return <canvas ref={canvasRef} className="pointer-events-none absolute inset-0 h-full w-full" aria-hidden="true" />
}

function StampOverlay(props: Parameters<typeof MarkerOverlay>[0] & { stamp: StampAsset }) {
  const frame = getStampFrame(props.job, {
    stamp: props.stamp,
    scale: props.settings.markerScale,
    placement: props.job.markerPlacement,
    override: props.job.markerOverride,
  })
  const svgStyle = props.stamp.format === "svg" ? {
    backgroundColor: props.job.markerPlacement.color,
    maskImage: `url("${props.stamp.previewUrl}")`, WebkitMaskImage: `url("${props.stamp.previewUrl}")`,
    maskPosition: "center", WebkitMaskPosition: "center",
    maskRepeat: "no-repeat", WebkitMaskRepeat: "no-repeat",
    maskSize: "contain", WebkitMaskSize: "contain",
  } : {
    backgroundImage: `url("${props.stamp.previewUrl}")`,
    backgroundPosition: "center", backgroundRepeat: "no-repeat", backgroundSize: "contain",
  }
  return <DraggableMarker label="拖动水印图案" onPointer={props.onPointer} style={{
    left: `${frame.x / props.job.width * 100}%`,
    top: `${frame.y / props.job.height * 100}%`,
    width: `${frame.width / props.job.width * 100}%`,
    aspectRatio: String(props.stamp.aspectRatio),
    opacity: props.marker.opacity,
    ...svgStyle,
  }} />
}

function TextOverlay(props: Parameters<typeof MarkerOverlay>[0]) {
  const font = getWatermarkFont(props.settings.markerFont)
  const fontSizeRatio = getMarkerSize(props.job.width, props.job.height, props.marker.scale) / props.job.width * 100
  return <DraggableMarker label="拖动文字标记" onPointer={props.onPointer} style={{
    left: `${props.marker.x * 100}%`, top: `${props.marker.y * 100}%`,
    opacity: props.marker.opacity,
    color: props.settings.autoMarkerColor ? props.job.markerPlacement.color : props.settings.markerColor,
    maxWidth: props.settings.autoWrap ? "72%" : "none",
    whiteSpace: props.settings.autoWrap ? "pre-wrap" : "pre",
    fontFamily: font.family, fontWeight: props.settings.markerFontWeight,
    fontSize: `${fontSizeRatio}cqi`,
  }}>{props.settings.markText.trim()}</DraggableMarker>
}

function DraggableMarker(props: Readonly<{
  label: string
  onPointer: (event: React.PointerEvent<HTMLButtonElement>) => void
  style: React.CSSProperties
  children?: React.ReactNode
}>) {
  const move = (event: React.PointerEvent<HTMLButtonElement>) => {
    if (event.buttons === 1) props.onPointer(event)
  }
  return <button type="button" aria-label={props.label}
    className="absolute cursor-move touch-none text-center leading-tight [overflow-wrap:anywhere]"
    onPointerDown={props.onPointer} onPointerMove={move}
    style={{ ...props.style, transform: "translate(-50%, -50%)" }}>{props.children}</button>
}

function resolvePreviewMarker(job: ImageJob, settings: WatermarkSettings) {
  return {
    x: job.markerOverride?.x ?? job.markerPlacement.x,
    y: job.markerOverride?.y ?? job.markerPlacement.y,
    opacity: job.markerOverride?.opacity ?? settings.markerOpacity,
    scale: job.markerOverride?.scale ?? settings.markerScale,
  }
}

function OverrideControls({
  job, settings, canRecalculate, isRecalculating, onRecalculate, onChange,
  isCalculatingColor, autoMarkerColor, onRecalculateColor,
}: Readonly<{
  job: ImageJob; settings: WatermarkSettings
  canRecalculate: boolean; isRecalculating: boolean; isCalculatingColor: boolean
  autoMarkerColor: boolean
  onRecalculate: (jobId: string) => void
  onRecalculateColor: (jobId: string) => void
  onChange: (jobId: string, override?: MarkerOverride) => void
}>) {
  const override = job.markerOverride
  const opacity = override?.opacity ?? settings.markerOpacity
  const scale = override?.scale ?? settings.markerScale
  const patch = (values: Partial<MarkerOverride>) => onChange(job.id, {
    x: override?.x ?? job.markerPlacement.x, y: override?.y ?? job.markerPlacement.y,
    opacity, scale, ...values,
  })
  return <div className="mt-4 grid gap-3 rounded-lg border bg-muted/20 p-3 sm:grid-cols-[minmax(0,1fr)_minmax(0,1fr)_auto] sm:items-end">
    <MiniSlider label="水印大小" value={scale} min={0.7} max={1.8}
      display={`${Math.round(scale * 100)}%`} onChange={(value) => patch({ scale: value })} />
    <MiniSlider label="水印透明度" value={opacity} min={0.12} max={1}
      display={`${Math.round(opacity * 100)}%`} onChange={(value) => patch({ opacity: value })} />
    {settings.markerKind !== "tiled" ? <div className="flex gap-2 sm:justify-end">
      <Button variant="outline" size="sm" disabled={!canRecalculate || isRecalculating}
        onClick={() => onRecalculate(job.id)}>
        <RefreshCw className={isRecalculating ? "size-4 animate-spin" : "size-4"} />按内容选位
      </Button>
      <Button variant="outline" size="sm"
        disabled={!canRecalculate || !autoMarkerColor || isCalculatingColor}
        onClick={() => onRecalculateColor(job.id)}>
        <RefreshCw className={isCalculatingColor ? "size-4 animate-spin" : "size-4"} />按位置配色
      </Button>
    </div> : null}
  </div>
}

function MiniSlider(props: Readonly<{
  label: string; value: number; min: number; max: number; display: string
  onChange: (value: number) => void
}>) {
  return <div className="grid gap-2">
    <div className="flex justify-between gap-2"><Label>{props.label}</Label>
      <span className="text-xs text-muted-foreground">{props.display}</span></div>
    <Slider value={[props.value]} min={props.min} max={props.max} step={0.01}
      onValueChange={([value]) => props.onChange(value)} />
  </div>
}

function clampMarkerCenter(value: number, extent: number, inset: number): number {
  if (inset * 2 >= extent) return 0.5
  return Math.min(extent - inset, Math.max(inset, value)) / extent
}
