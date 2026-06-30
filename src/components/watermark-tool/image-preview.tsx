import { useEffect, useState } from "react"

import { Badge } from "@/components/ui/badge"
import {
  getResolvedFontWeight,
  getWatermarkFontFamily,
  getWatermarkFontFeatureSettings,
  getWatermarkFontStyle,
} from "@/lib/watermark/fonts"
import { normalizeImageWatermarkAlpha } from "@/lib/watermark/image-alpha"
import { getImageWatermarkSrc } from "@/lib/watermark/image-watermarks"
import type { ImageJob, WatermarkSettings } from "@/lib/watermark/types"

type ImagePreviewProps = {
  job?: ImageJob
  settings: WatermarkSettings
}

export function ImagePreview({ job, settings }: ImagePreviewProps) {
  return (
    <section className="flex min-h-[520px] flex-col rounded-lg border bg-card p-4 shadow-sm">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-lg font-semibold">预览</h2>
          <p className="text-sm text-muted-foreground">参数统一应用到所有已上传图片</p>
        </div>
        <Badge variant="secondary">本地处理</Badge>
      </div>

      <div className="mt-4 flex flex-1 items-center justify-center rounded-lg bg-[linear-gradient(45deg,rgba(0,0,0,.04)_25%,transparent_25%),linear-gradient(-45deg,rgba(0,0,0,.04)_25%,transparent_25%),linear-gradient(45deg,transparent_75%,rgba(0,0,0,.04)_75%),linear-gradient(-45deg,transparent_75%,rgba(0,0,0,.04)_75%)] bg-[length:24px_24px] bg-[position:0_0,0_12px,12px_-12px,-12px_0] p-4">
        {job ? (
          <div className="w-full max-w-3xl overflow-hidden rounded-lg border bg-background shadow-xl">
            <div className="relative">
              <img
                src={job.outputUrl ?? job.previewUrl}
                alt={job.name}
                className="max-h-[62vh] w-full object-contain"
              />
              {!job.outputUrl && <PreviewOverlay settings={settings} />}
            </div>
          </div>
        ) : (
          <div className="max-w-sm text-center text-sm text-muted-foreground">
            上传图片后会在这里显示预览。生成前展示的是参数示意，导出后会显示实际处理结果。
          </div>
        )}
      </div>
    </section>
  )
}

function PreviewOverlay({ settings }: { settings: WatermarkSettings }) {
  if (settings.watermarkKind === "image") {
    return <ImageWatermarkPreview settings={settings} />
  }

  if (settings.watermarkMode === "lowerText") {
    return <LowerTextPreview settings={settings} />
  }

  return <TiledPreview settings={settings} />
}

function ImageWatermarkPreview({ settings }: { settings: WatermarkSettings }) {
  const [normalizedSrc, setNormalizedSrc] = useState<string>()
  const sourceSrc = getImageWatermarkSrc(settings.imageWatermark)

  useEffect(() => {
    let isMounted = true
    let objectUrl: string | undefined

    async function loadWatermark() {
      const response = await fetch(sourceSrc)

      if (!response.ok) {
        return
      }

      const blob = await response.blob()
      const bitmap = await createImageBitmap(blob)
      const canvas = normalizeImageWatermarkAlpha(bitmap)

      bitmap.close()

      canvas.toBlob((normalizedBlob) => {
        if (!normalizedBlob || !isMounted) {
          return
        }

        objectUrl = URL.createObjectURL(normalizedBlob)
        setNormalizedSrc(objectUrl)
      }, "image/png")
    }

    loadWatermark()

    return () => {
      isMounted = false
      if (objectUrl) URL.revokeObjectURL(objectUrl)
    }
  }, [sourceSrc])

  return (
    <img
      src={normalizedSrc ?? sourceSrc}
      alt=""
      aria-hidden="true"
      className="pointer-events-none absolute inset-0 size-full object-cover"
      style={{ opacity: settings.watermarkOpacity }}
    />
  )
}

function TiledPreview({ settings }: { settings: WatermarkSettings }) {
  const text = [settings.lowerTextLine1, settings.lowerTextLine2].filter(Boolean).join(" · ")
  const previewFontSize = Math.min(settings.watermarkSize * 0.55, Math.max(13, 520 / Math.max(text.length, 1)))
  const previewDensity = Math.max(46, settings.watermarkDensity * 0.38)
  const itemCount = Math.max(18, Math.min(48, Math.ceil(1800 / previewDensity) * 4))

  return (
    <div className="pointer-events-none absolute inset-0 overflow-hidden">
      <div
        className="absolute inset-[-28%] grid place-items-center text-center font-semibold"
        style={{
          color: getPreviewColor(settings),
          opacity: settings.watermarkOpacity,
          transform: `rotate(${settings.watermarkAngle}deg)`,
          fontFamily: getWatermarkFontFamily(settings.watermarkFont),
          fontStyle: getWatermarkFontStyle(settings),
          fontFeatureSettings: getWatermarkFontFeatureSettings(settings),
          fontWeight: getResolvedFontWeight(settings, 600),
          fontSize: `${previewFontSize}px`,
          gap: `${previewDensity * 0.55}px ${previewDensity}px`,
          gridTemplateColumns: `repeat(${Math.max(1, Math.ceil(itemCount / 3))}, max-content)`,
        }}
      >
        {Array.from({ length: itemCount }, (_, index) => (
          <span key={index} className="whitespace-nowrap">
            {text}
          </span>
        ))}
      </div>
    </div>
  )
}

function LowerTextPreview({ settings }: { settings: WatermarkSettings }) {
  const lines = [settings.lowerTextLine1, settings.lowerTextLine2].filter(Boolean)
  const longestLine = lines.reduce((longest, line) => Math.max(longest, line.length), 1)
  const previewFontSize = Math.min(settings.watermarkSize * 0.55, Math.max(12, 440 / longestLine))

  return (
    <div className="pointer-events-none absolute inset-0 overflow-hidden">
      <div
        className="absolute inset-x-[8%] bottom-[21%] grid gap-1 text-center font-semibold"
        style={{
          color: getPreviewColor(settings),
          opacity: settings.watermarkOpacity,
          fontFamily: getWatermarkFontFamily(settings.watermarkFont),
          fontStyle: getWatermarkFontStyle(settings),
          fontFeatureSettings: getWatermarkFontFeatureSettings(settings),
          fontWeight: getResolvedFontWeight(settings, 600),
          fontSize: `${previewFontSize}px`,
        }}
      >
        {lines.map((line, index) => (
          <span key={line || index} className="truncate whitespace-nowrap">
            {line}
          </span>
        ))}
      </div>
    </div>
  )
}

function getPreviewColor(settings: WatermarkSettings) {
  return settings.watermarkColorMode === "auto" ? "#111827" : settings.watermarkColor
}