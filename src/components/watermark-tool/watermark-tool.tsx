"use client"

import { startTransition, useEffect, useRef, useState } from "react"

import { FileDropzone } from "./file-dropzone"
import { ImagePreview } from "./image-preview"
import { SettingsPanel } from "./settings-panel"
import { ThemeToggle } from "./theme-toggle"
import { defaultWatermarkSettings } from "@/lib/watermark/defaults"
import { readImageSize, renderWatermarkedImage } from "@/lib/watermark/render"
import type { ImageJob, WatermarkSettings } from "@/lib/watermark/types"

const supportedTypes = new Set(["image/png", "image/jpeg", "image/webp"])

export function WatermarkTool() {
  const [settings, setSettings] = useState<WatermarkSettings>(() =>
    normalizeWatermarkSettings(defaultWatermarkSettings),
  )
  const [jobs, setJobs] = useState<ImageJob[]>([])
  const [selectedId, setSelectedId] = useState<string>()
  const [isReading, setIsReading] = useState(false)
  const [isProcessing, setIsProcessing] = useState(false)
  const jobsRef = useRef<ImageJob[]>([])

  const selectedJob = jobs.find((job) => job.id === selectedId) ?? jobs[0]
  const processedCount = jobs.filter((job) => job.status === "done" && job.outputUrl).length
  const progress = jobs.length === 0 ? 0 : Math.round((processedCount / jobs.length) * 100)

  useEffect(() => {
    jobsRef.current = jobs
  }, [jobs])

  useEffect(() => {
    return () => {
      jobsRef.current.forEach((job) => {
        URL.revokeObjectURL(job.previewUrl)
        if (job.outputUrl) URL.revokeObjectURL(job.outputUrl)
      })
    }
  }, [])

  useEffect(() => {
    setSettings((currentSettings) => normalizeWatermarkSettings(currentSettings))
  }, [])

  async function handleFilesSelected(files: File[]) {
    const imageFiles = files.filter((file) => supportedTypes.has(file.type))

    if (imageFiles.length === 0) {
      return
    }

    setIsReading(true)

    const nextJobs = await Promise.all(
      imageFiles.map(async (file) => {
        const size = await readImageSize(file)

        return {
          id: crypto.randomUUID(),
          file,
          name: file.name,
          previewUrl: URL.createObjectURL(file),
          width: size.width,
          height: size.height,
          status: "ready" as const,
        }
      }),
    )

    startTransition(() => {
      setJobs((currentJobs) => [...currentJobs, ...nextJobs])
      setSelectedId((currentId) => currentId ?? nextJobs[0]?.id)
      setIsReading(false)
    })
  }

  function handleClear() {
    jobs.forEach((job) => {
      URL.revokeObjectURL(job.previewUrl)
      if (job.outputUrl) URL.revokeObjectURL(job.outputUrl)
    })
    setJobs([])
    setSelectedId(undefined)
  }

  function handleSettingsChange(nextSettings: WatermarkSettings) {
    setSettings(normalizeWatermarkSettings(nextSettings))
    setJobs((currentJobs) =>
      currentJobs.map((job) => {
        if (!job.outputUrl) {
          return job
        }

        URL.revokeObjectURL(job.outputUrl)

        return {
          ...job,
          status: "ready",
          outputUrl: undefined,
          outputName: undefined,
        }
      }),
    )
  }

  async function handleGenerateAll() {
    setIsProcessing(true)

    for (const job of jobs) {
      setJobs((currentJobs) => updateJob(currentJobs, job.id, { status: "processing" }))

      try {
        const rendered = await renderWatermarkedImage(job.file, settings)
        const outputUrl = URL.createObjectURL(rendered.blob)

        setJobs((currentJobs) =>
          updateJob(currentJobs, job.id, {
            status: "done",
            outputUrl,
            outputName: rendered.fileName,
            width: rendered.width,
            height: rendered.height,
            error: undefined,
          }),
        )
      } catch (error) {
        setJobs((currentJobs) =>
          updateJob(currentJobs, job.id, {
            status: "error",
            error: error instanceof Error ? error.message : "处理失败",
          }),
        )
      }
    }

    setIsProcessing(false)
  }

  function handleDownloadAll() {
    jobs.forEach((job, index) => {
      if (!job.outputUrl) return

      window.setTimeout(() => {
        const link = document.createElement("a")
        link.href = job.outputUrl ?? ""
        link.download = job.outputName ?? `${job.name}-preview.jpg`
        link.click()
      }, index * 160)
    })
  }

  return (
    <main className="min-h-screen bg-[radial-gradient(circle_at_top_left,rgba(20,184,166,.14),transparent_32%),linear-gradient(135deg,#fffaf2_0%,#f7faf9_52%,#eef6ff_100%)] px-4 py-5 text-foreground transition-colors dark:bg-[radial-gradient(circle_at_top_left,rgba(20,184,166,.18),transparent_30%),linear-gradient(135deg,#101513_0%,#151923_52%,#0d1117_100%)] sm:px-6 lg:px-8">
      <div className="mx-auto flex w-full max-w-7xl flex-col gap-5">
        <div className="flex justify-end">
          <ThemeToggle />
        </div>
        <div className="grid gap-5 xl:grid-cols-[360px_minmax(0,1fr)_390px]">
          <FileDropzone
            jobs={jobs}
            selectedId={selectedJob?.id}
            isReading={isReading}
            onFilesSelected={handleFilesSelected}
            onSelectJob={setSelectedId}
            onClear={handleClear}
          />
          <ImagePreview job={selectedJob} settings={settings} />
          <SettingsPanel
            settings={settings}
            jobCount={jobs.length}
            processedCount={processedCount}
            progress={progress}
            isProcessing={isProcessing}
            onChange={handleSettingsChange}
            onGenerateAll={handleGenerateAll}
            onDownloadAll={handleDownloadAll}
          />
        </div>
      </div>
    </main>
  )
}

function normalizeWatermarkSettings(settings: Partial<WatermarkSettings>) {
  return { ...defaultWatermarkSettings, ...settings }
}

function updateJob(jobs: ImageJob[], id: string, patch: Partial<ImageJob>) {
  return jobs.map((job) => {
    if (job.id !== id) {
      return job
    }

    if (patch.outputUrl && job.outputUrl) {
      URL.revokeObjectURL(job.outputUrl)
    }

    return { ...job, ...patch }
  })
}