"use client"

import { useEffect, useRef, useState } from "react"

import { defaultWatermarkSettings } from "@/lib/watermark/defaults"
import { measureMarkerFootprint } from "@/lib/watermark/marker"
import { analyzeMarkerColor, analyzeMarkerPlacement, readImageMetadata } from "@/lib/watermark/placement"
import { renderWatermarkedImage } from "@/lib/watermark/render"
import { getStampDimensions, parseStampFile } from "@/lib/watermark/stamp"
import type { ImageJob, MarkerOverride, StampAsset, WatermarkSettings } from "@/lib/watermark/types"

const SUPPORTED_TYPES = new Set(["image/png", "image/jpeg", "image/webp"])
const DOWNLOAD_INTERVAL_MS = 160

function useJobStore() {
  const [jobs, setJobs] = useState<ImageJob[]>([])
  const [selectedId, setSelectedId] = useState<string>()
  const [isReading, setIsReading] = useState(false)
  const [message, setMessage] = useState<string>()
  const jobsRef = useRef<ImageJob[]>([])
  useEffect(() => { jobsRef.current = jobs }, [jobs])
  useEffect(() => () => revokeJobs(jobsRef.current), [])
  return { jobs, setJobs, jobsRef, selectedId, setSelectedId, isReading, setIsReading, message, setMessage }
}

function useRunControl() {
  const [isProcessing, setIsProcessing] = useState(false)
  const runRef = useRef(0)
  const cancel = () => {
    runRef.current += 1
    setIsProcessing(false)
  }
  return { isProcessing, setIsProcessing, runRef, cancel }
}

function useStampState() {
  const [stamp, setStamp] = useState<StampAsset>()
  const [error, setError] = useState<string>()
  const stampRef = useRef<StampAsset | undefined>(undefined)
  const requestRef = useRef(0)
  const replace = (next?: StampAsset) => {
    if (stampRef.current) URL.revokeObjectURL(stampRef.current.previewUrl)
    stampRef.current = next
    setStamp(next)
  }
  const clear = () => { requestRef.current += 1; replace(); setError(undefined) }
  const load = async (file?: File) => {
    const requestId = ++requestRef.current
    replace()
    setError(undefined)
    if (!file) return
    try {
      const parsed = await parseStampFile(file)
      if (requestId !== requestRef.current) return
      const previewUrl = URL.createObjectURL(parsed.blob)
      replace({ ...parsed, previewUrl })
    } catch (caught) {
      if (requestId === requestRef.current) setError(errorMessage(caught))
    }
  }
  useEffect(() => () => { if (stampRef.current) URL.revokeObjectURL(stampRef.current.previewUrl) }, [])
  return { stamp, error, load, clear }
}

function useFileSelection(store: ReturnType<typeof useJobStore>) {
  return async (files: File[]) => {
    const supported = files.filter((file) => SUPPORTED_TYPES.has(file.type))
    const rejected = files.length - supported.length
    if (supported.length === 0) {
      store.setMessage("没有可读取的 PNG、JPEG 或 WebP 图片。")
      return
    }
    store.setIsReading(true)
    store.setMessage(rejected ? `${rejected} 个不支持的文件已拒绝。` : undefined)
    const results = await Promise.allSettled(supported.map(createJob))
    const nextJobs = results.flatMap((result) => result.status === "fulfilled" ? [result.value] : [])
    const errors = results.flatMap((result) => result.status === "rejected" ? [String(result.reason)] : [])
    if (errors.length > 0) store.setMessage(errors.join("；"))
    store.setJobs((current) => [...current, ...nextJobs])
    store.setSelectedId((current) => current ?? nextJobs[0]?.id)
    store.setIsReading(false)
  }
}

function useJobMutations(input: Readonly<{
  store: ReturnType<typeof useJobStore>
  run: ReturnType<typeof useRunControl>
  setSettings: (settings: WatermarkSettings) => void
  settings: WatermarkSettings
}>) {
  const invalidate = () => {
    input.run.cancel()
    revokeOutputs(input.store.jobsRef.current)
    input.store.setJobs((jobs) => jobs.map(resetJobOutput))
  }
  const clear = () => {
    input.run.cancel(); revokeJobs(input.store.jobsRef.current)
    input.store.setJobs([]); input.store.setSelectedId(undefined); input.store.setMessage(undefined)
  }
  const changeSettings = (settings: WatermarkSettings) => {
    invalidate()
    if (settings.markerKind !== input.settings.markerKind) {
      input.store.setJobs((jobs) => jobs.map((job) => ({ ...job, markerOverride: undefined })))
    }
    input.setSettings(settings)
  }
  const changeOverride = (id: string, override?: MarkerOverride) => {
    input.run.cancel()
    const current = input.store.jobsRef.current.find((job) => job.id === id)
    if (current) revokeOutputs([current])
    input.store.setJobs((jobs) => updateJob(jobs, id, { ...clearOutputPatch(), markerOverride: override }))
  }
  return { invalidate, clear, changeSettings, changeOverride }
}

export function useWatermarkController() {
  const [settings, setSettings] = useState(defaultWatermarkSettings)
  const [recalculatingId, setRecalculatingId] = useState<string>()
  const [calculatingColorId, setCalculatingColorId] = useState<string>()
  const store = useJobStore()
  const run = useRunControl()
  const stampState = useStampState()
  const mutations = useJobMutations({ store, run, setSettings, settings })
  const handleFilesSelected = useFileSelection(store)
  const handleStampFileChange = async (file?: File) => { mutations.invalidate(); await stampState.load(file) }
  const handleReset = () => { mutations.changeSettings(defaultWatermarkSettings); stampState.clear() }
  const handleGenerateAll = useBatchProcessing({ store, run, settings, stamp: stampState.stamp })
  const handleRecalculatePlacement = async (id: string) => {
    const job = store.jobsRef.current.find((candidate) => candidate.id === id)
    if (!job) return
    run.cancel()
    setRecalculatingId(id)
    store.setMessage(undefined)
    try {
      const footprint = await resolvePlacementFootprint(job, settings, stampState.stamp)
      const markerPlacement = await analyzeMarkerPlacement(job.file, footprint)
      const current = store.jobsRef.current.find((candidate) => candidate.id === id)
      if (current) revokeOutputs([current])
      store.setJobs((jobs) => updateJob(jobs, id, {
        ...clearOutputPatch(), markerPlacement, markerOverride: undefined,
      }))
    } catch (caught) {
      store.setMessage(errorMessage(caught))
    } finally {
      setRecalculatingId(undefined)
    }
  }
  const handleRecalculateColor = async (id: string) => {
    const job = store.jobsRef.current.find((candidate) => candidate.id === id)
    if (!job) return
    run.cancel()
    setCalculatingColorId(id)
    store.setMessage(undefined)
    try {
      const footprint = await resolvePlacementFootprint(
        job, settings, stampState.stamp, job.markerOverride?.scale ?? settings.markerScale,
      )
      const position = job.markerOverride ?? job.markerPlacement
      const color = await analyzeMarkerColor(job.file, position, footprint)
      const current = store.jobsRef.current.find((candidate) => candidate.id === id)
      if (current) revokeOutputs([current])
      store.setJobs((jobs) => updateJob(jobs, id, {
        ...clearOutputPatch(), markerPlacement: { ...job.markerPlacement, color },
      }))
    } catch (caught) {
      store.setMessage(errorMessage(caught))
    } finally {
      setCalculatingColorId(undefined)
    }
  }
  const selectedJob = store.jobs.find((job) => job.id === store.selectedId) ?? store.jobs[0]
  const processedCount = store.jobs.filter((job) => job.status === "done").length
  const progress = store.jobs.length === 0 ? 0 : Math.round(processedCount / store.jobs.length * 100)
  return {
    settings, stamp: stampState.stamp, stampError: stampState.error,
    jobs: store.jobs, selectedJob, processedCount, progress,
    isReading: store.isReading, isProcessing: run.isProcessing,
    recalculatingId, calculatingColorId, message: store.message,
    setSelectedId: store.setSelectedId, handleFilesSelected,
    handleClear: mutations.clear, handleSettingsChange: mutations.changeSettings,
    handleOverrideChange: mutations.changeOverride,
    handleRecalculatePlacement, handleRecalculateColor,
    handleStampFileChange, handleReset,
    handleGenerateAll, handleDownloadAll: () => downloadAll(store.jobs),
  }
}

async function resolvePlacementFootprint(
  job: ImageJob,
  settings: WatermarkSettings,
  stamp?: StampAsset,
  scale = settings.markerScale,
) {
  if (settings.markerKind === "text") {
    return measureMarkerFootprint(job.width, job.height, { ...settings, markerScale: scale })
  }
  if (!stamp) throw new Error("请先选择有效的 SVG 或 PNG 水印图案。")
  const dimensions = getStampDimensions(job.width, job.height, stamp.aspectRatio, scale)
  return { widthRatio: dimensions.width / job.width, heightRatio: dimensions.height / job.height }
}

function useBatchProcessing(input: Readonly<{
  store: ReturnType<typeof useJobStore>; run: ReturnType<typeof useRunControl>
  settings: WatermarkSettings; stamp?: StampAsset
}>) {
  return async () => {
    if (!hasMarker(input.settings, input.stamp)) return
    const runId = ++input.run.runRef.current
    input.run.setIsProcessing(true)
    input.store.setMessage(undefined)
    for (const job of input.store.jobsRef.current) {
      if (runId !== input.run.runRef.current) break
      await processJob({ ...input, job, runId })
    }
    if (runId === input.run.runRef.current) input.run.setIsProcessing(false)
  }
}

async function processJob(input: Readonly<{
  store: ReturnType<typeof useJobStore>; run: ReturnType<typeof useRunControl>
  settings: WatermarkSettings; stamp?: StampAsset; job: ImageJob; runId: number
}>) {
  input.store.setJobs((jobs) => updateJob(jobs, input.job.id, { status: "processing", error: undefined }))
  try {
    const rendered = await renderWatermarkedImage({
      file: input.job.file, settings: input.settings, stamp: input.stamp,
      markerPlacement: input.job.markerPlacement, markerOverride: input.job.markerOverride,
    })
    const outputUrl = URL.createObjectURL(rendered.blob)
    if (input.runId !== input.run.runRef.current) return URL.revokeObjectURL(outputUrl)
    const previous = input.store.jobsRef.current.find((job) => job.id === input.job.id)
    if (previous) revokeOutputs([previous])
    input.store.setJobs((jobs) => updateJob(jobs, input.job.id, {
      status: "done", width: rendered.width, height: rendered.height,
      outputUrl, outputName: rendered.fileName,
    }))
  } catch (caught) {
    if (input.runId !== input.run.runRef.current) return
    const detail = errorMessage(caught)
    input.store.setJobs((jobs) => updateJob(jobs, input.job.id, { status: "error", error: detail }))
    input.store.setMessage(`${input.job.name}：${detail}`)
  }
}

async function createJob(file: File): Promise<ImageJob> {
  const metadata = await readImageMetadata(file)
  return { id: crypto.randomUUID(), file, name: file.name,
    previewUrl: URL.createObjectURL(file), status: "ready", ...metadata }
}

function hasMarker(settings: WatermarkSettings, stamp?: StampAsset) {
  return settings.markerKind !== "stamp" ? Boolean(settings.markText.trim()) : Boolean(stamp)
}

function downloadAll(jobs: readonly ImageJob[]) {
  jobs.filter((job) => job.outputUrl && job.outputName).forEach((job, index) => {
    window.setTimeout(() => triggerDownload(job.outputUrl!, job.outputName!), index * DOWNLOAD_INTERVAL_MS)
  })
}

function clearOutputPatch() { return { status: "ready" as const, outputUrl: undefined, outputName: undefined, error: undefined } }
function resetJobOutput(job: ImageJob): ImageJob { return { ...job, ...clearOutputPatch() } }
function updateJob(jobs: ImageJob[], id: string, patch: Partial<ImageJob>) { return jobs.map((job) => job.id === id ? { ...job, ...patch } : job) }
function errorMessage(error: unknown) { return error instanceof Error ? error.message : String(error) }
function triggerDownload(url: string, name: string) { const link = document.createElement("a"); link.href = url; link.download = name; link.click() }
function revokeJobs(jobs: readonly ImageJob[]) { jobs.forEach((job) => { URL.revokeObjectURL(job.previewUrl); revokeOutputs([job]) }) }
function revokeOutputs(jobs: readonly ImageJob[]) { jobs.forEach((job) => { if (job.outputUrl) URL.revokeObjectURL(job.outputUrl) }) }
