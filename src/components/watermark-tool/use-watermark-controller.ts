"use client"

import { useEffect, useRef, useState } from "react"

import {
  generateIdentity, importIdentity, publicKeyFile,
  type AuthorProfile, type WatermarkIdentity,
} from "@/lib/proof/identity"
import { defaultWatermarkSettings } from "@/lib/watermark/defaults"
import { readImageMetadata } from "@/lib/watermark/placement"
import { renderWatermarkedImage } from "@/lib/watermark/render"
import type { ImageJob, MarkerOverride, WatermarkSettings } from "@/lib/watermark/types"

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
  const abortRef = useRef<AbortController | undefined>(undefined)
  const cancel = () => {
    runRef.current += 1
    abortRef.current?.abort()
    abortRef.current = undefined
    setIsProcessing(false)
  }
  return { isProcessing, setIsProcessing, runRef, abortRef, cancel }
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
}>) {
  const clear = () => {
    input.run.cancel()
    revokeJobs(input.store.jobsRef.current)
    input.store.setJobs([])
    input.store.setSelectedId(undefined)
    input.store.setMessage(undefined)
  }
  const changeSettings = (settings: WatermarkSettings) => {
    input.run.cancel()
    revokeOutputs(input.store.jobsRef.current)
    input.setSettings(settings)
    input.store.setJobs((jobs) => jobs.map(resetJobOutput))
  }
  const changeOverride = (id: string, override?: MarkerOverride) => {
    input.run.cancel()
    const current = input.store.jobsRef.current.find((job) => job.id === id)
    if (current) revokeOutputs([current])
    input.store.setJobs((jobs) => updateJob(jobs, id, { ...clearOutputPatch(), markerOverride: override }))
  }
  return { clear, changeSettings, changeOverride }
}

function useIdentityState(setMessage: (message?: string) => void) {
  const [identity, setIdentity] = useState<WatermarkIdentity>()
  const [profileDraft, setProfileDraft] = useState<AuthorProfile>({ creator: "", email: "" })
  const generate = async () => {
    try {
      const value = await generateIdentity(profileDraft)
      setIdentity(value.identity)
      downloadJson(value.privateFile, "wtr-private-key.json")
      setMessage("密钥对已生成。私钥只保存在刚下载的文件中；公钥可通过“导出公钥”单独下载。")
    } catch (error) { setMessage(errorMessage(error)) }
  }
  const importPrivate = async (file: File) => {
    try {
      const imported = await importIdentity(await file.text())
      setIdentity(imported)
      setProfileDraft(imported.profile)
      setMessage("作者私钥已载入。")
    } catch (error) { setMessage(errorMessage(error)) }
  }
  const exportPublic = () => {
    if (!identity) throw new Error("尚未载入作者私钥。")
    downloadJson(publicKeyFile(identity), "wtr-public-key.json")
  }
  return { identity, profileDraft, setProfileDraft, generate, importPrivate, exportPublic }
}

export function useWatermarkController() {
  const [settings, setSettings] = useState(defaultWatermarkSettings)
  const store = useJobStore()
  const run = useRunControl()
  const identity = useIdentityState(store.setMessage)
  const mutations = useJobMutations({ store, run, setSettings })
  const handleFilesSelected = useFileSelection(store)
  const handleGenerateAll = useBatchProcessing({ store, run, settings, identity: identity.identity })
  const selectedJob = store.jobs.find((job) => job.id === store.selectedId) ?? store.jobs[0]
  const processedCount = store.jobs.filter((job) => job.status === "done").length
  const progress = store.jobs.length === 0 ? 0 : Math.round(processedCount / store.jobs.length * 100)
  return {
    settings, jobs: store.jobs, selectedJob, processedCount, progress,
    isReading: store.isReading, isProcessing: run.isProcessing, message: store.message,
    identity: identity.identity, authorProfile: identity.profileDraft,
    setAuthorProfile: identity.setProfileDraft, setSelectedId: store.setSelectedId,
    handleFilesSelected, handleClear: mutations.clear, handleSettingsChange: mutations.changeSettings,
    handleOverrideChange: mutations.changeOverride, handleGenerateKeyPair: identity.generate,
    handleImportPrivateKey: identity.importPrivate, handleExportPublicKey: identity.exportPublic,
    handleGenerateAll, handleDownloadAll: () => downloadAll(store.jobs),
  }
}

function useBatchProcessing(input: Readonly<{
  store: ReturnType<typeof useJobStore>
  run: ReturnType<typeof useRunControl>
  settings: WatermarkSettings
  identity?: WatermarkIdentity
}>) {
  return async () => {
    if (input.settings.includeProof && !input.identity) {
      input.store.setMessage("请先生成或导入作者私钥。")
      return
    }
    const runId = ++input.run.runRef.current
    const controller = new AbortController()
    input.run.abortRef.current = controller
    input.run.setIsProcessing(true)
    input.store.setMessage(undefined)
    for (const job of input.store.jobsRef.current) {
      if (runId !== input.run.runRef.current) break
      await processJob({ ...input, job, runId, controller })
    }
    if (runId === input.run.runRef.current) input.run.setIsProcessing(false)
  }
}

async function processJob(input: Readonly<{
  store: ReturnType<typeof useJobStore>; run: ReturnType<typeof useRunControl>
  settings: WatermarkSettings; identity?: WatermarkIdentity; job: ImageJob
  runId: number; controller: AbortController
}>) {
  input.store.setJobs((jobs) => updateJob(jobs, input.job.id, { status: "processing", error: undefined }))
  try {
    const rendered = await renderWatermarkedImage({
      file: input.job.file, settings: input.settings, masterKey: input.identity?.masterKey,
      signingKey: input.identity?.signingKey, markerPlacement: input.job.markerPlacement,
      markerOverride: input.job.markerOverride,
    }, input.controller.signal)
    const artifacts = createArtifactUrls(input.job.name, rendered)
    if (input.runId !== input.run.runRef.current) return revokeArtifactUrls(artifacts)
    const previous = input.store.jobsRef.current.find((job) => job.id === input.job.id)
    if (previous) revokeOutputs([previous])
    input.store.setJobs((jobs) => updateJob(jobs, input.job.id, {
      status: "done", width: rendered.width, height: rendered.height,
      outputUrl: artifacts.outputUrl, outputName: rendered.fileName,
      proofUrl: artifacts.proofUrl, proofName: artifacts.proofName,
    }))
  } catch (error) {
    if (input.runId !== input.run.runRef.current) return
    const message = errorMessage(error)
    input.store.setJobs((jobs) => updateJob(jobs, input.job.id, { status: "error", error: message }))
    input.store.setMessage(`${input.job.name}：${message}`)
  }
}

async function createJob(file: File): Promise<ImageJob> {
  const metadata = await readImageMetadata(file)
  return { id: crypto.randomUUID(), file, name: file.name,
    previewUrl: URL.createObjectURL(file), status: "ready", ...metadata }
}

function createArtifactUrls(name: string, rendered: Awaited<ReturnType<typeof renderWatermarkedImage>>) {
  const base = name.replace(/\.[^.]+$/, "") || "watermarked"
  return {
    outputUrl: URL.createObjectURL(rendered.blob),
    proofUrl: rendered.proof ? jsonUrl(rendered.proof) : undefined,
    proofName: rendered.proof ? `${base}.wtr-proof.json` : undefined,
  }
}

function downloadAll(jobs: readonly ImageJob[]) {
  const downloads = jobs.flatMap((job) => [
    job.outputUrl && { url: job.outputUrl, name: job.outputName },
    job.proofUrl && { url: job.proofUrl, name: job.proofName },
  ]).filter(isDownload)
  downloads.forEach((item, index) => {
    window.setTimeout(() => triggerDownload(item.url, item.name), index * DOWNLOAD_INTERVAL_MS)
  })
}

function jsonUrl(value: unknown) { return URL.createObjectURL(new Blob([JSON.stringify(value, null, 2)], { type: "application/json" })) }
function clearOutputPatch() { return { status: "ready" as const, outputUrl: undefined, outputName: undefined, proofUrl: undefined, proofName: undefined, error: undefined } }
function resetJobOutput(job: ImageJob): ImageJob { return { ...job, ...clearOutputPatch() } }
function updateJob(jobs: ImageJob[], id: string, patch: Partial<ImageJob>) { return jobs.map((job) => job.id === id ? { ...job, ...patch } : job) }
function errorMessage(error: unknown) { return error instanceof Error ? error.message : String(error) }
function isDownload(value: false | "" | undefined | { url: string; name?: string }): value is { url: string; name: string } { return Boolean(value && value.name) }
function triggerDownload(url: string, name: string) { const link = document.createElement("a"); link.href = url; link.download = name; link.click() }
function downloadJson(value: unknown, name: string) { const url = jsonUrl(value); triggerDownload(url, name); window.setTimeout(() => URL.revokeObjectURL(url), DOWNLOAD_INTERVAL_MS) }
function revokeJobs(jobs: readonly ImageJob[]) { jobs.forEach((job) => { URL.revokeObjectURL(job.previewUrl); revokeOutputs([job]) }) }
function revokeOutputs(jobs: readonly ImageJob[]) { jobs.forEach((job) => [job.outputUrl, job.proofUrl].forEach((url) => { if (url) URL.revokeObjectURL(url) })) }
function revokeArtifactUrls(value: ReturnType<typeof createArtifactUrls>) {
  [value.outputUrl, value.proofUrl].forEach((url) => { if (url) URL.revokeObjectURL(url) })
}
