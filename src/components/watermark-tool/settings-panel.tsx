import { Download, FileArchive, RotateCcw } from "lucide-react"

import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Progress } from "@/components/ui/progress"
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select"
import { Separator } from "@/components/ui/separator"
import { Slider } from "@/components/ui/slider"
import { Switch } from "@/components/ui/switch"
import { Textarea } from "@/components/ui/textarea"
import {
  defaultCompressedMaxOutputSize,
  defaultWatermarkSettings,
} from "@/lib/watermark/defaults"
import { getWatermarkFontMeta, watermarkFontOptions } from "@/lib/watermark/fonts"
import { imageWatermarks } from "@/lib/watermark/image-watermarks"
import type {
  ExportFormat,
  ImageWatermark,
  WatermarkColorMode,
  WatermarkFont,
  WatermarkKind,
  WatermarkMode,
  WatermarkSettings,
} from "@/lib/watermark/types"

type SettingsPanelProps = {
  settings: WatermarkSettings
  jobCount: number
  processedCount: number
  progress: number
  isProcessing: boolean
  onChange: (settings: WatermarkSettings) => void
  onGenerateAll: () => void
  onDownloadAll: () => void
}

export function SettingsPanel({
  settings,
  jobCount,
  processedCount,
  progress,
  isProcessing,
  onChange,
  onGenerateAll,
  onDownloadAll,
}: SettingsPanelProps) {
  const selectedFont = getWatermarkFontMeta(settings.watermarkFont)
  const update = <Key extends keyof WatermarkSettings>(
    key: Key,
    value: WatermarkSettings[Key],
  ) => onChange({ ...settings, [key]: value })

  return (
    <section className="rounded-lg border bg-card p-4 shadow-sm">
      <div className="flex items-center justify-between gap-3">
        <div>
          <h2 className="text-lg font-semibold">打码模板</h2>
          <p className="text-sm text-muted-foreground">统一套用到本批次所有稿件</p>
        </div>
        <Button variant="ghost" size="icon" onClick={() => onChange(defaultWatermarkSettings)}>
          <RotateCcw className="size-4" />
        </Button>
      </div>

      <div className="mt-5 grid gap-4">
        <div className="grid gap-2">
          <Label>水印类型</Label>
          <Select
            value={settings.watermarkKind}
            onValueChange={(value) => update("watermarkKind", value as WatermarkKind)}
          >
            <SelectTrigger className="w-full">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="text">文字水印</SelectItem>
              <SelectItem value="image">图片水印</SelectItem>
            </SelectContent>
          </Select>
        </div>
        {settings.watermarkKind === "image" && (
          <div className="grid gap-2">
            <Label>水印图片</Label>
            <Select
              value={settings.imageWatermark}
              onValueChange={(value) => update("imageWatermark", value as ImageWatermark)}
            >
              <SelectTrigger className="w-full">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {imageWatermarks.map((watermark) => (
                  <SelectItem key={watermark.value} value={watermark.value}>
                    {watermark.label}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
        )}
        {settings.watermarkKind === "text" && (
          <>
        <div className="grid gap-2">
          <Label>水印方式</Label>
          <Select
            value={settings.watermarkMode}
            onValueChange={(value) => update("watermarkMode", value as WatermarkMode)}
          >
            <SelectTrigger className="w-full">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="lowerText">固定位置</SelectItem>
              <SelectItem value="tiled">铺满图片</SelectItem>
            </SelectContent>
          </Select>
        </div>
        <TextField
          id="lower-text-line-1"
          label="版权信息"
          value={settings.lowerTextLine1}
          onChange={(value) => update("lowerTextLine1", value)}
        />
        <div className="grid gap-2">
          <Label htmlFor="lower-text-line-2">防盗提示</Label>
          <Textarea
            id="lower-text-line-2"
            value={settings.lowerTextLine2}
            rows={2}
            autoComplete="off"
            onChange={(event) => update("lowerTextLine2", event.target.value)}
          />
        </div>
          </>
        )}
      </div>

      <Separator className="my-5" />

      <div className="grid gap-5">
        {settings.watermarkKind === "text" && (
          <>
        <div className="grid grid-cols-2 gap-3">
          <div className="grid gap-2">
            <Label>颜色模式</Label>
            <Select
              value={settings.watermarkColorMode}
              onValueChange={(value) => update("watermarkColorMode", value as WatermarkColorMode)}
            >
              <SelectTrigger className="w-full">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="auto">自动适配</SelectItem>
                <SelectItem value="manual">手动颜色</SelectItem>
              </SelectContent>
            </Select>
          </div>
          <div className="grid gap-2">
            <Label htmlFor="watermark-color">水印颜色</Label>
            <div className="flex gap-2">
              <Input
                id="watermark-color"
                type="color"
                value={settings.watermarkColor}
                onChange={(event) => update("watermarkColor", event.target.value)}
                disabled={settings.watermarkColorMode === "auto"}
                className="h-9 w-12 shrink-0 p-1"
              />
              <Input
                value={settings.watermarkColor}
                onChange={(event) => update("watermarkColor", event.target.value)}
                aria-label="水印颜色值"
                disabled={settings.watermarkColorMode === "auto"}
              />
            </div>
          </div>
        </div>
        <div className="grid gap-2">
          <Label>水印字体</Label>
          <Select
            value={settings.watermarkFont}
            onValueChange={(value) => update("watermarkFont", value as WatermarkFont)}
          >
            <SelectTrigger className="w-full">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {watermarkFontOptions.map((font) => (
                <SelectItem key={font.value} value={font.value}>
                  {font.label}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
        {selectedFont.variableWeight && (
          <SliderField
            label="字体字重"
            value={settings.watermarkFontWeight}
            min={selectedFont.variableWeight.min}
            max={selectedFont.variableWeight.max}
            step={selectedFont.variableWeight.step}
            display={String(settings.watermarkFontWeight)}
            onChange={(value) => update("watermarkFontWeight", value)}
          />
        )}
        {(selectedFont.supportsItalic || selectedFont.supportsLigatures) && (
          <div className="grid grid-cols-2 gap-3">
            {selectedFont.supportsItalic && (
              <SwitchField
                id="watermark-font-italic"
                label="斜体"
                checked={settings.watermarkFontItalic}
                onCheckedChange={(checked) => update("watermarkFontItalic", checked)}
              />
            )}
            {selectedFont.supportsLigatures && (
              <SwitchField
                id="watermark-font-ligatures"
                label="连字"
                checked={settings.watermarkFontLigatures}
                onCheckedChange={(checked) => update("watermarkFontLigatures", checked)}
              />
            )}
          </div>
        )}
          </>
        )}
        <SliderField
          label="水印透明度"
          value={settings.watermarkOpacity}
          min={0.18}
          max={1}
          step={0.01}
          display={`${Math.round(settings.watermarkOpacity * 100)}%`}
          onChange={(value) => update("watermarkOpacity", value)}
        />
        {settings.watermarkKind === "text" && (
          <SliderField
            label="水印字号"
            value={settings.watermarkSize}
            min={18}
            max={64}
            step={1}
            display={`${settings.watermarkSize}px`}
            onChange={(value) => update("watermarkSize", value)}
          />
        )}
        {settings.watermarkKind === "text" && settings.watermarkMode === "tiled" && (
          <>
            <SliderField
              label="水印密度"
              value={settings.watermarkDensity}
              min={120}
              max={360}
              step={10}
              display={`${settings.watermarkDensity}px`}
              onChange={(value) => update("watermarkDensity", value)}
            />
            <SliderField
              label="倾斜角度"
              value={settings.watermarkAngle}
              min={-45}
              max={45}
              step={1}
              display={`${settings.watermarkAngle}°`}
              onChange={(value) => update("watermarkAngle", value)}
            />
          </>
        )}
      </div>

      <Separator className="my-5" />

      <div className="grid gap-4">
        <div className="grid grid-cols-2 gap-3">
          <div className="grid gap-2">
            <Label>导出格式</Label>
            <Select
              value={settings.exportFormat}
              onValueChange={(value) => update("exportFormat", value as ExportFormat)}
            >
              <SelectTrigger className="w-full">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="image/jpeg">JPEG</SelectItem>
                <SelectItem value="image/png">PNG</SelectItem>
                <SelectItem value="image/webp">WebP</SelectItem>
              </SelectContent>
            </Select>
          </div>
          <TextField
            id="max-output-size"
            label="最大边长"
            type="number"
            value={String(settings.maxOutputSize)}
            disabled={settings.maxOutputSize === 0}
            onChange={(value) => update("maxOutputSize", clampNumber(value, 800, 3200))}
          />
        </div>
        <div className="flex items-center justify-between gap-3 rounded-md border bg-background/60 px-3 py-2">
          <Label htmlFor="keep-original-size">不压缩图片</Label>
          <Switch
            id="keep-original-size"
            checked={settings.maxOutputSize === 0}
            onCheckedChange={(checked) => update("maxOutputSize", checked ? 0 : defaultCompressedMaxOutputSize)}
          />
        </div>
        {settings.maxOutputSize !== 0 && (
          <SliderField
            label="压缩质量"
            value={settings.exportQuality}
            min={0.45}
            max={0.95}
            step={0.01}
            display={`${Math.round(settings.exportQuality * 100)}%`}
            onChange={(value) => update("exportQuality", value)}
          />
        )}
      </div>

      <div className="mt-5 grid gap-3">
        <Progress value={progress} />
        <div className="flex items-center justify-between text-xs text-muted-foreground">
          <span>{processedCount} / {jobCount} 已生成</span>
          <span>{isProcessing ? "处理中" : "待命"}</span>
        </div>
        <div className="grid grid-cols-2 gap-2">
          <Button onClick={onGenerateAll} disabled={jobCount === 0 || isProcessing}>
            <FileArchive className="size-4" />
            生成全部
          </Button>
          <Button variant="outline" onClick={onDownloadAll} disabled={processedCount === 0}>
            <Download className="size-4" />
            下载结果
          </Button>
        </div>
      </div>
    </section>
  )
}

function TextField({
  id,
  label,
  value,
  type = "text",
  disabled = false,
  onChange,
}: {
  id: string
  label: string
  value: string
  type?: string
  disabled?: boolean
  onChange: (value: string) => void
}) {
  return (
    <div className="grid gap-2">
      <Label htmlFor={id}>{label}</Label>
      <Input
        id={id}
        type={type}
        value={value}
        autoComplete="off"
        disabled={disabled}
        onChange={(event) => onChange(event.target.value)}
      />
    </div>
  )
}

function SliderField({
  label,
  value,
  min,
  max,
  step,
  display,
  onChange,
}: {
  label: string
  value: number
  min: number
  max: number
  step: number
  display: string
  onChange: (value: number) => void
}) {
  return (
    <div className="grid gap-2">
      <div className="flex items-center justify-between gap-3">
        <Label>{label}</Label>
        <span className="text-xs text-muted-foreground">{display}</span>
      </div>
      <Slider value={[value]} min={min} max={max} step={step} onValueChange={([next]) => onChange(next)} />
    </div>
  )
}

function SwitchField({
  id,
  label,
  checked,
  onCheckedChange,
}: {
  id: string
  label: string
  checked: boolean
  onCheckedChange: (checked: boolean) => void
}) {
  return (
    <div className="flex items-center justify-between gap-3 rounded-md border bg-background/60 px-3 py-2">
      <Label htmlFor={id}>{label}</Label>
      <Switch id={id} checked={checked} onCheckedChange={onCheckedChange} />
    </div>
  )
}

function clampNumber(value: string, min: number, max: number) {
  const parsed = Number(value)

  if (!Number.isFinite(parsed)) {
    return min
  }

  return Math.min(max, Math.max(min, parsed))
}