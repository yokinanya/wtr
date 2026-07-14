import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Label } from "@/components/ui/label"
import { Slider } from "@/components/ui/slider"
import { getWatermarkFont } from "@/lib/watermark/fonts"
import type { ImageJob, MarkerOverride, WatermarkSettings } from "@/lib/watermark/types"

type ImagePreviewProps = Readonly<{
  job?: ImageJob
  settings: WatermarkSettings
  onOverrideChange: (jobId: string, override?: MarkerOverride) => void
}>

export function ImagePreview({ job, settings, onOverrideChange }: ImagePreviewProps) {
  return (
    <section className="flex min-h-[520px] min-w-0 flex-col rounded-lg border bg-card p-4 shadow-sm xl:h-full xl:min-h-0 xl:overflow-y-auto xl:overscroll-contain xl:[scrollbar-gutter:stable]">
      <header className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-lg font-semibold">逐图预览</h2>
          <p className="text-sm text-muted-foreground">拖动标记可覆盖自动选位</p>
        </div>
        <Badge variant="secondary">像素仅在本地处理</Badge>
      </header>

      <div className="mt-4 flex flex-1 items-center justify-center rounded-lg bg-[linear-gradient(45deg,rgba(0,0,0,.04)_25%,transparent_25%),linear-gradient(-45deg,rgba(0,0,0,.04)_25%,transparent_25%)] bg-[length:24px_24px] p-4">
        {job ? (
          <PreviewCanvas job={job} settings={settings} onOverrideChange={onOverrideChange} />
        ) : (
          <p className="max-w-sm text-center text-sm text-muted-foreground">上传图片后会分析低干扰区域并显示可见标记。</p>
        )}
      </div>
      {job && <OverrideControls job={job} settings={settings} onChange={onOverrideChange} />}
    </section>
  )
}

function PreviewCanvas({ job, settings, onOverrideChange }: ImagePreviewProps & { job: ImageJob }) {
  const marker = resolvePreviewMarker(job, settings)

  function handlePointer(event: React.PointerEvent<HTMLButtonElement>) {
    const bounds = event.currentTarget.parentElement?.getBoundingClientRect()
    if (!bounds) return
    event.currentTarget.setPointerCapture(event.pointerId)
    onOverrideChange(job.id, {
      x: clampRatio((event.clientX - bounds.left) / bounds.width),
      y: clampRatio((event.clientY - bounds.top) / bounds.height),
      opacity: marker.opacity,
      scale: marker.scale,
    })
  }

  return (
    <div className="relative w-full max-w-3xl overflow-hidden rounded-lg border bg-background shadow-xl [container-type:inline-size]">
      <img src={job.outputUrl ?? job.previewUrl} alt={job.name} width={job.width} height={job.height}
        className="max-h-[60vh] w-full object-contain" />
      <MarkerOverlay job={job} settings={settings} marker={marker} onPointer={handlePointer} />
    </div>
  )
}

function MarkerOverlay(props: Readonly<{
  job: ImageJob
  settings: WatermarkSettings
  marker: ReturnType<typeof resolvePreviewMarker>
  onPointer: (event: React.PointerEvent<HTMLButtonElement>) => void
}>) {
  if (props.job.outputUrl || !props.settings.markText.trim()) return null
  const font = getWatermarkFont(props.settings.markerFont)
  const move = (event: React.PointerEvent<HTMLButtonElement>) => {
    if (event.buttons === 1) props.onPointer(event)
  }
  return (
    <button type="button" aria-label="拖动可见标记"
      className="absolute cursor-move touch-none text-center leading-tight [overflow-wrap:anywhere]"
      onPointerDown={props.onPointer} onPointerMove={move}
      style={{
        left: `${props.marker.x * 100}%`, top: `${props.marker.y * 100}%`,
        opacity: props.marker.opacity, color: props.job.markerPlacement.color,
        maxWidth: props.settings.autoWrap ? "72%" : "none",
        whiteSpace: props.settings.autoWrap ? "pre-wrap" : "pre",
        fontFamily: font.family, fontWeight: props.settings.markerFontWeight,
        fontSize: `clamp(12px, ${2.6 * props.marker.scale}cqi, ${48 * props.marker.scale}px)`,
        transform: "translate(-50%, -50%)",
      }}
    >{props.settings.markText.trim()}</button>
  )
}

function resolvePreviewMarker(job: ImageJob, settings: WatermarkSettings) {
  return {
    x: job.markerOverride?.x ?? job.markerPlacement.x,
    y: job.markerOverride?.y ?? job.markerPlacement.y,
    opacity: job.markerOverride?.opacity ?? settings.markerOpacity,
    scale: job.markerOverride?.scale ?? settings.markerScale,
  }
}

function OverrideControls({ job, settings, onChange }: Readonly<{
  job: ImageJob
  settings: WatermarkSettings
  onChange: (jobId: string, override?: MarkerOverride) => void
}>) {
  const override = job.markerOverride
  const opacity = override?.opacity ?? settings.markerOpacity
  const scale = override?.scale ?? settings.markerScale
  const patch = (values: Partial<MarkerOverride>) => onChange(job.id, {
    x: override?.x ?? job.markerPlacement.x,
    y: override?.y ?? job.markerPlacement.y,
    opacity,
    scale,
    ...values,
  })
  return (
    <div className="mt-4 grid gap-3 rounded-lg border bg-muted/20 p-3 sm:grid-cols-[1fr_1fr_auto] sm:items-end">
      <MiniSlider label="本图大小" value={scale} min={0.7} max={1.8} onChange={(value) => patch({ scale: value })} />
      <MiniSlider label="本图透明度" value={opacity} min={0.12} max={0.5} onChange={(value) => patch({ opacity: value })} />
      <Button variant="outline" size="sm" disabled={!override} onClick={() => onChange(job.id)}>恢复自动</Button>
    </div>
  )
}

function MiniSlider(props: Readonly<{
  label: string; value: number; min: number; max: number; onChange: (value: number) => void
}>) {
  return (
    <div className="grid gap-2">
      <Label>{props.label}</Label>
      <Slider value={[props.value]} min={props.min} max={props.max} step={0.01} onValueChange={([value]) => props.onChange(value)} />
    </div>
  )
}

function clampRatio(value: number): number {
  return Math.min(0.94, Math.max(0.06, value))
}
