import { Download, FileArchive, RotateCcw, Stamp, Type } from "lucide-react"

import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Progress } from "@/components/ui/progress"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { Separator } from "@/components/ui/separator"
import { Slider } from "@/components/ui/slider"
import { Switch } from "@/components/ui/switch"
import { Textarea } from "@/components/ui/textarea"
import { getWatermarkFont, watermarkFontOptions } from "@/lib/watermark/fonts"
import type { ExportFormat, MarkerKind, StampAsset, WatermarkFont, WatermarkSettings } from "@/lib/watermark/types"

type SettingsPanelProps = Readonly<{
  settings: WatermarkSettings
  stamp?: StampAsset
  stampError?: string
  jobCount: number
  processedCount: number
  progress: number
  isProcessing: boolean
  onChange: (settings: WatermarkSettings) => void
  onStampFileChange: (file?: File) => void
  onReset: () => void
  onGenerateAll: () => void
  onDownloadAll: () => void
}>

export function SettingsPanel(props: SettingsPanelProps) {
  return (
    <section className="min-w-0 rounded-lg border bg-card p-4 shadow-sm xl:h-full xl:min-h-0 xl:overflow-y-auto xl:overscroll-contain xl:[scrollbar-gutter:stable]">
      <header className="flex items-center justify-between gap-3">
        <div><h2 className="text-lg font-semibold">标记水印</h2>
          <p className="text-sm text-muted-foreground">文字、SVG 印章或 PNG Logo，像素仅在本地处理</p></div>
        <Button variant="ghost" size="icon" aria-label="重置水印设置" onClick={props.onReset}>
          <RotateCcw className="size-4" />
        </Button>
      </header>
      <MarkerSettings {...props} />
      <Separator className="my-5" />
      <ExportSettings settings={props.settings} onChange={props.onChange} />
      <ActionFooter {...props} />
    </section>
  )
}

function MarkerSettings(props: SettingsPanelProps) {
  const { settings, onChange } = props
  return (
    <div className="mt-5 grid gap-4">
      <Field label="水印图案">
        <Select value={settings.markerKind} onValueChange={(value) => {
          const markerKind = value as MarkerKind
          onChange(markerKind === "tiled" && settings.markerKind !== "tiled"
            ? { ...settings, markerKind, markerOpacity: 0.16, markerScale: 1, markerFont: "sans", markerFontWeight: 500, markerColor: "#0ea5e9", autoMarkerColor: false }
            : { ...settings, markerKind })
        }}>
          <SelectTrigger className="w-full"><SelectValue /></SelectTrigger>
          <SelectContent>
            <SelectItem value="text"><Type className="size-4" />文字</SelectItem>
            <SelectItem value="tiled"><Type className="size-4" />高密度文字平铺</SelectItem>
            <SelectItem value="stamp"><Stamp className="size-4" />SVG / PNG 图案</SelectItem>
          </SelectContent>
        </Select>
      </Field>
      {settings.markerKind !== "stamp"
        ? <TextSettings settings={settings} onChange={onChange} />
        : <StampSettings stamp={props.stamp} error={props.stampError} onChange={props.onStampFileChange} />}
    </div>
  )
}

function TextSettings({ settings, onChange }: Pick<SettingsPanelProps, "settings" | "onChange">) {
  const update = <Key extends keyof WatermarkSettings>(key: Key, value: WatermarkSettings[Key]) =>
    onChange({ ...settings, [key]: value })
  const selectedFont = getWatermarkFont(settings.markerFont)
  const changeFont = (font: WatermarkFont) => {
    const meta = getWatermarkFont(font)
    onChange({ ...settings, markerFont: font, markerFontWeight: meta.defaultWeight })
  }
  return <>
    <Field label="标记信息" htmlFor="mark-text"><Textarea id="mark-text" value={settings.markText}
      maxLength={80} rows={3} placeholder="例如：© 作者名 / 禁止转载"
      onChange={(event) => update("markText", event.target.value)} /></Field>
    {settings.markerKind === "tiled" ? <p className="text-xs text-muted-foreground">文字以 -30° 斜向平铺整张图片；换行会合并为空格。</p> : <ToggleField id="marker-auto-wrap" label="自动换行" checked={settings.autoWrap}
      onChange={(checked) => update("autoWrap", checked)} />}
    <Field label="标记字体"><Select value={settings.markerFont} onValueChange={(value) => changeFont(value as WatermarkFont)}>
      <SelectTrigger className="w-full"><SelectValue /></SelectTrigger>
      <SelectContent>{watermarkFontOptions.map((font) =>
        <SelectItem key={font.value} value={font.value}>{font.label}</SelectItem>)}</SelectContent>
    </Select></Field>
    <Field label="字体颜色" htmlFor="marker-color">
      <div className="flex items-center gap-3">
        <Input id="marker-color" type="color" value={settings.markerColor}
          disabled={settings.autoMarkerColor} className="h-10 w-16 cursor-pointer p-1"
          onChange={(event) => update("markerColor", event.target.value)} />
        <div className="flex flex-1 items-center justify-between rounded-md border bg-background/60 px-3 py-2">
          <Label htmlFor="marker-auto-color">自动对比色</Label>
          <Switch id="marker-auto-color" checked={settings.autoMarkerColor}
            onCheckedChange={(checked) => update("autoMarkerColor", checked)} />
        </div>
      </div>
    </Field>
    <RangeField label="字体字重" value={settings.markerFontWeight} min={selectedFont.minWeight}
      max={selectedFont.maxWeight} step={selectedFont.weightStep} display={String(settings.markerFontWeight)}
      onChange={(value) => update("markerFontWeight", value)} />
  </>
}

function StampSettings(props: Readonly<{ stamp?: StampAsset; error?: string; onChange: (file?: File) => void }>) {
  return <Field label="水印图案" htmlFor="watermark-stamp">
    <Input id="watermark-stamp" type="file" accept="image/svg+xml,image/png,.svg,.png" onChange={(event) => {
      props.onChange(event.target.files?.[0])
      event.target.value = ""
    }} />
    <p className="text-xs text-muted-foreground">{props.stamp?.name ?? "未选择；最大 2 MiB，支持静态 SVG 或透明 PNG。"}</p>
    {props.error ? <p role="alert" className="text-xs text-destructive">{props.error}</p> : null}
  </Field>
}

function ExportSettings({ settings, onChange }: Pick<SettingsPanelProps, "settings" | "onChange">) {
  const update = <Key extends keyof WatermarkSettings>(key: Key, value: WatermarkSettings[Key]) =>
    onChange({ ...settings, [key]: value })
  return <div className="grid gap-4">
    <Field label="导出格式"><Select value={settings.exportFormat}
      onValueChange={(value) => update("exportFormat", value as ExportFormat)}>
      <SelectTrigger className="w-full"><SelectValue /></SelectTrigger>
      <SelectContent>
        <SelectItem value="original">保持原格式</SelectItem>
        <SelectItem value="image/png">PNG</SelectItem>
        <SelectItem value="image/jpeg">JPEG</SelectItem>
        <SelectItem value="image/webp">WebP</SelectItem>
      </SelectContent>
    </Select></Field>
    {settings.exportFormat === "image/jpeg" || settings.exportFormat === "image/webp" ? <RangeField label="有损编码质量"
      value={settings.exportQuality} min={0.6} max={1} step={0.01}
      display={`${Math.round(settings.exportQuality * 100)}%`}
      onChange={(value) => update("exportQuality", value)} /> : null}
    <p className="text-xs text-muted-foreground">保持原格式会沿用每张源图的 PNG、JPEG 或 WebP 编码；像素尺寸不变。</p>
  </div>
}

function ActionFooter(props: SettingsPanelProps) {
  const hasMarker = props.settings.markerKind !== "stamp" ? Boolean(props.settings.markText.trim()) : Boolean(props.stamp)
  return <div className="mt-5 grid gap-3">
    <Progress value={props.progress} />
    <div className="flex justify-between text-xs text-muted-foreground">
      <span>{props.processedCount} / {props.jobCount} 已完成</span><span>{props.isProcessing ? "处理中" : "待命"}</span>
    </div>
    <div className="grid grid-cols-2 gap-2">
      <Button onClick={props.onGenerateAll} disabled={!hasMarker || props.jobCount === 0 || props.isProcessing}>
        <FileArchive className="size-4" />生成全部
      </Button>
      <Button variant="outline" onClick={props.onDownloadAll} disabled={props.processedCount === 0}>
        <Download className="size-4" />下载结果
      </Button>
    </div>
  </div>
}

function Field(props: Readonly<{ label: string; htmlFor?: string; children: React.ReactNode }>) {
  return <div className="grid gap-2"><Label htmlFor={props.htmlFor}>{props.label}</Label>{props.children}</div>
}

function RangeField(props: Readonly<{
  label: string; value: number; min: number; max: number; step: number; display: string
  onChange: (value: number) => void
}>) {
  return <div className="grid gap-2">
    <div className="flex justify-between"><Label>{props.label}</Label><span className="text-xs text-muted-foreground">{props.display}</span></div>
    <Slider value={[props.value]} min={props.min} max={props.max} step={props.step}
      onValueChange={([value]) => props.onChange(value)} />
  </div>
}

function ToggleField(props: Readonly<{ id: string; label: string; checked: boolean; onChange: (checked: boolean) => void }>) {
  return <div className="flex items-center justify-between rounded-md border bg-background/60 px-3 py-2">
    <Label htmlFor={props.id}>{props.label}</Label>
    <Switch id={props.id} checked={props.checked} onCheckedChange={props.onChange} />
  </div>
}
