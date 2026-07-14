import { Download, FileArchive, KeyRound, RotateCcw } from "lucide-react"

import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Progress } from "@/components/ui/progress"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { Separator } from "@/components/ui/separator"
import { Slider } from "@/components/ui/slider"
import { Switch } from "@/components/ui/switch"
import { Textarea } from "@/components/ui/textarea"
import {
  AUTHOR_CREATOR_MAX_LENGTH, AUTHOR_EMAIL_MAX_LENGTH, type AuthorProfile,
} from "@/lib/proof/identity"
import { defaultWatermarkSettings } from "@/lib/watermark/defaults"
import { getWatermarkFont, watermarkFontOptions } from "@/lib/watermark/fonts"
import type { ExportFormat, WatermarkFont, WatermarkSettings } from "@/lib/watermark/types"

const WORK_STATEMENT_MAX_LENGTH = 500

type SettingsPanelProps = Readonly<{
  settings: WatermarkSettings
  jobCount: number
  processedCount: number
  progress: number
  isProcessing: boolean
  isIdentityReady: boolean
  authorProfile: AuthorProfile
  loadedProfile?: AuthorProfile
  onAuthorProfileChange: (profile: AuthorProfile) => void
  onGenerateKeyPair: () => void
  onImportPrivateKey: (file: File) => void
  onExportPublicKey: () => void
  onChange: (settings: WatermarkSettings) => void
  onGenerateAll: () => void
  onDownloadAll: () => void
}>

export function SettingsPanel(props: SettingsPanelProps) {
  return (
    <section className="min-w-0 rounded-lg border bg-card p-4 shadow-sm xl:h-full xl:min-h-0 xl:overflow-y-auto xl:overscroll-contain xl:[scrollbar-gutter:stable]">
      <header className="flex items-center justify-between gap-3">
        <div>
          <h2 className="text-lg font-semibold">标记水印</h2>
          <p className="text-sm text-muted-foreground">多行可见标记，可选来源证明</p>
        </div>
        <Button variant="ghost" size="icon" onClick={() => props.onChange(defaultWatermarkSettings)}>
          <RotateCcw className="size-4" />
        </Button>
      </header>

      <MarkerSettings settings={props.settings} onChange={props.onChange} />
      <Separator className="my-5" />
      <ProofOptions {...props} />
      <Separator className="my-5" />

      <ExportSettings settings={props.settings} onChange={props.onChange} />
      <ActionFooter {...props} />
    </section>
  )
}

function ProofOptions(props: SettingsPanelProps) {
  const toggleProof = (includeProof: boolean) =>
    props.onChange({ ...props.settings, includeProof })
  return (
    <div className="grid gap-3">
      <ToggleField id="include-proof" label="生成来源证明" checked={props.settings.includeProof}
        onChange={toggleProof} />
      <p className="text-xs text-muted-foreground">
        关闭时只生成可见标记图片；开启后才写入隐水印并生成签名证明。
      </p>
      {props.settings.includeProof && <>
        <ProofSettings settings={props.settings} onChange={props.onChange} />
        <Separator className="my-2" />
        <KeySection {...props} />
      </>}
    </div>
  )
}

function ProofSettings({ settings, onChange }: Pick<SettingsPanelProps, "settings" | "onChange">) {
  const update = <Key extends keyof WatermarkSettings>(key: Key, value: WatermarkSettings[Key]) =>
    onChange({ ...settings, [key]: value })
  return (
    <div className="mt-5 grid gap-3 rounded-lg border bg-background/40 p-3">
      <div><h3 className="text-sm font-medium">作品证明信息</h3>
        <p className="text-xs text-muted-foreground">只写入签名证明，不绘制到图片。</p></div>
      <Field label="说明（可选）" htmlFor="work-statement"><Textarea id="work-statement" rows={2}
        value={settings.workStatement} maxLength={WORK_STATEMENT_MAX_LENGTH}
        onChange={(event) => update("workStatement", event.target.value)} /></Field>
    </div>
  )
}

function MarkerSettings({ settings, onChange }: Pick<SettingsPanelProps, "settings" | "onChange">) {
  const update = <Key extends keyof WatermarkSettings>(key: Key, value: WatermarkSettings[Key]) =>
    onChange({ ...settings, [key]: value })
  const selectedFont = getWatermarkFont(settings.markerFont)
  const changeFont = (font: WatermarkFont) => {
    const meta = getWatermarkFont(font)
    onChange({ ...settings, markerFont: font, markerFontWeight: meta.defaultWeight })
  }
  return (
    <div className="mt-5 grid gap-4">
      <Field label="标记信息" htmlFor="mark-text">
        <Textarea id="mark-text" value={settings.markText} maxLength={80} rows={3}
          placeholder="例如：© 作者名 / 禁止转载"
          onChange={(event) => update("markText", event.target.value)} />
      </Field>
      <ToggleField id="marker-auto-wrap" label="自动换行" checked={settings.autoWrap}
        onChange={(checked) => update("autoWrap", checked)} />
      <Field label="标记字体">
        <Select value={settings.markerFont} onValueChange={(value) => changeFont(value as WatermarkFont)}>
          <SelectTrigger className="w-full"><SelectValue /></SelectTrigger>
          <SelectContent>{watermarkFontOptions.map((font) =>
            <SelectItem key={font.value} value={font.value}>{font.label}</SelectItem>)}</SelectContent>
        </Select>
      </Field>
      <RangeField label="字体字重" value={settings.markerFontWeight}
        min={selectedFont.minWeight} max={selectedFont.maxWeight} step={selectedFont.weightStep}
        display={String(settings.markerFontWeight)}
        onChange={(value) => update("markerFontWeight", value)} />
      <RangeField label="标记透明度" value={settings.markerOpacity} min={0.12} max={0.5}
        step={0.01} display={`${Math.round(settings.markerOpacity * 100)}%`}
        onChange={(value) => update("markerOpacity", value)} />
      <RangeField label="标记大小" value={settings.markerScale} min={0.7} max={1.8}
        step={0.05} display={`${Math.round(settings.markerScale * 100)}%`}
        onChange={(value) => update("markerScale", value)} />
    </div>
  )
}

function ExportSettings({ settings, onChange }: Pick<SettingsPanelProps, "settings" | "onChange">) {
  const update = <Key extends keyof WatermarkSettings>(key: Key, value: WatermarkSettings[Key]) =>
    onChange({ ...settings, [key]: value })
  return (
    <div className="grid gap-4">
      <Field label="导出格式">
        <Select value={settings.exportFormat} onValueChange={(value) => update("exportFormat", value as ExportFormat)}>
          <SelectTrigger className="w-full"><SelectValue /></SelectTrigger>
          <SelectContent><SelectItem value="image/png">PNG</SelectItem><SelectItem value="image/webp">WebP</SelectItem></SelectContent>
        </Select>
      </Field>
      {settings.exportFormat === "image/webp" && (
        <RangeField label="有损编码质量" value={settings.exportQuality} min={0.6} max={1}
          step={0.01} display={`${Math.round(settings.exportQuality * 100)}%`}
          onChange={(value) => update("exportQuality", value)} />
      )}
      <p className="text-xs text-muted-foreground">{settings.includeProof
        ? "始终保留原始像素尺寸。network-v1 已验证 PNG、WebP q75、JPEG q60 与最多 125% 放大；不支持缩小、裁剪或旋转。"
        : "只绘制可见标记并保持原始像素尺寸，不生成隐水印或签名证明。"}</p>
    </div>
  )
}

function ActionFooter(props: SettingsPanelProps) {
  return (
    <div className="mt-5 grid gap-3">
      <Progress value={props.progress} />
      <div className="flex justify-between text-xs text-muted-foreground">
        <span>{props.processedCount} / {props.jobCount} 已完成</span>
        <span>{props.isProcessing ? "处理中" : "待命"}</span>
      </div>
      <div className="grid grid-cols-2 gap-2">
        <Button onClick={props.onGenerateAll} disabled={!canGenerate(props)}><FileArchive className="size-4" />生成全部</Button>
        <Button variant="outline" onClick={props.onDownloadAll} disabled={props.processedCount === 0}><Download className="size-4" />下载结果</Button>
      </div>
    </div>
  )
}

function KeySection(props: SettingsPanelProps) {
  if (props.isIdentityReady && props.loadedProfile) return <LoadedKeySection {...props} profile={props.loadedProfile} />
  return <NewKeySection {...props} />
}

function LoadedKeySection(props: SettingsPanelProps & { profile: AuthorProfile }) {
  return (
    <div className="grid gap-3">
      <div className="flex items-center gap-2 text-sm font-medium"><KeyRound className="size-4" />{props.profile.creator}</div>
      {props.profile.email && <p className="text-xs text-muted-foreground">{props.profile.email}</p>}
      <ToggleField id="require-timestamp" label="要求 RFC 3161 时间戳"
        checked={props.settings.requireTimestamp}
        onChange={(checked) => props.onChange({ ...props.settings, requireTimestamp: checked })} />
      <p className="text-xs text-muted-foreground">开启后时间戳失败会终止生成。</p>
      <div className="grid grid-cols-2 gap-2">
        <Button variant="outline" size="sm" onClick={props.onExportPublicKey}>导出公钥</Button>
        <PrivateKeyInput id="private-key-import" label="更换私钥" size="sm" onImport={props.onImportPrivateKey} />
      </div>
    </div>
  )
}

function NewKeySection(props: SettingsPanelProps) {
  const update = (key: keyof AuthorProfile, value: string) =>
    props.onAuthorProfileChange({ ...props.authorProfile, [key]: value })
  return (
    <div className="grid gap-3">
      <p className="text-xs text-muted-foreground">作者档案写入公钥文件并由私钥自签名；邮箱可留空。</p>
      <Field label="制作者" htmlFor="author-creator"><Input id="author-creator"
        value={props.authorProfile.creator} maxLength={AUTHOR_CREATOR_MAX_LENGTH}
        onChange={(event) => update("creator", event.target.value)} /></Field>
      <Field label="联系邮箱" htmlFor="author-email"><Input id="author-email" type="email"
        value={props.authorProfile.email} maxLength={AUTHOR_EMAIL_MAX_LENGTH}
        onChange={(event) => update("email", event.target.value)} /></Field>
      <Button variant="outline" onClick={props.onGenerateKeyPair}>
        <KeyRound className="size-4" />生成并下载私钥
      </Button>
      <PrivateKeyInput id="private-key-import-locked" label="导入已有私钥" onImport={props.onImportPrivateKey} />
    </div>
  )
}

function PrivateKeyInput(props: Readonly<{
  id: string; label: string; size?: "default" | "sm"; onImport: (file: File) => void
}>) {
  return <><Button variant="outline" size={props.size} asChild>
    <Label htmlFor={props.id} className="cursor-pointer">{props.label}</Label>
  </Button>
    <Input id={props.id} type="file" accept="application/json,.json" className="hidden" onChange={(event) => {
      const file = event.target.files?.[0]
      if (file) props.onImport(file)
      event.target.value = ""
    }} /></>
}

function Field(props: Readonly<{ label: string; htmlFor?: string; children: React.ReactNode }>) {
  return <div className="grid gap-2"><Label htmlFor={props.htmlFor}>{props.label}</Label>{props.children}</div>
}

function RangeField(props: Readonly<{
  label: string; value: number; min: number; max: number; step: number
  display: string; onChange: (value: number) => void
}>) {
  return (
    <div className="grid gap-2">
      <div className="flex justify-between"><Label>{props.label}</Label><span className="text-xs text-muted-foreground">{props.display}</span></div>
      <Slider value={[props.value]} min={props.min} max={props.max} step={props.step} onValueChange={([value]) => props.onChange(value)} />
    </div>
  )
}

function ToggleField(props: Readonly<{
  id: string; label: string; checked: boolean; onChange: (checked: boolean) => void
}>) {
  return (
    <div className="flex items-center justify-between rounded-md border bg-background/60 px-3 py-2">
      <Label htmlFor={props.id}>{props.label}</Label>
      <Switch id={props.id} checked={props.checked} onCheckedChange={props.onChange} />
    </div>
  )
}

function canGenerate(props: SettingsPanelProps): boolean {
  return props.jobCount > 0 && !props.isProcessing
    && (!props.settings.includeProof || props.isIdentityReady)
    && props.settings.markText.trim().length > 0
}
