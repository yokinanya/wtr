"use client"

import { ImagePlus, Upload } from "lucide-react"
import { useState } from "react"

import { Button } from "@/components/ui/button"
import { cn } from "@/lib/utils"
import type { ImageJob } from "@/lib/watermark/types"

type FileDropzoneProps = {
  jobs: ImageJob[]
  selectedId?: string
  isReading: boolean
  onFilesSelected: (files: File[]) => void
  onSelectJob: (id: string) => void
  onClear: () => void
}

export function FileDropzone({
  jobs,
  selectedId,
  isReading,
  onFilesSelected,
  onSelectJob,
  onClear,
}: FileDropzoneProps) {
  return (
    <section className="rounded-lg border bg-card p-4 shadow-sm xl:flex xl:h-full xl:min-h-0 xl:flex-col">
      <DropArea onFilesSelected={onFilesSelected} />

      <div className="mt-4 flex items-center justify-between gap-3">
        <div className="text-xs text-muted-foreground">
          {jobs.length > 0 ? `${jobs.length} 张待处理` : "尚未选择图片"}
        </div>
        <Button variant="ghost" size="sm" onClick={onClear} disabled={jobs.length === 0}>
          清空
        </Button>
      </div>

      <JobList jobs={jobs} selectedId={selectedId} onSelectJob={onSelectJob} />

      {isReading && (
        <p className="mt-3 text-xs text-muted-foreground">正在读取图片尺寸...</p>
      )}
    </section>
  )
}

function DropArea({ onFilesSelected }: Pick<FileDropzoneProps, "onFilesSelected">) {
  const [isDragging, setIsDragging] = useState(false)
  const handleDrop = (event: React.DragEvent<HTMLLabelElement>) => {
    event.preventDefault()
    setIsDragging(false)
    onFilesSelected(Array.from(event.dataTransfer.files))
  }
  return (
    <label className={cn(
      "flex min-h-44 cursor-pointer flex-col items-center justify-center gap-3 rounded-lg border border-dashed border-muted-foreground/35 bg-muted/30 px-4 text-center transition hover:bg-muted/50",
      isDragging && "border-foreground bg-muted/60 ring-2 ring-ring/30",
    )} onDragEnter={(event) => { event.preventDefault(); setIsDragging(true) }}
      onDragOver={(event) => { event.preventDefault(); event.dataTransfer.dropEffect = "copy" }}
      onDragLeave={(event) => {
        if (!event.currentTarget.contains(event.relatedTarget as Node | null)) setIsDragging(false)
      }} onDrop={handleDrop}>
      <span className="flex size-11 items-center justify-center rounded-lg bg-background shadow-sm"><Upload className="size-5" /></span>
      <span className="space-y-1">
        <span className="block text-sm font-semibold">上传稿件图片</span>
        <span className="block text-xs text-muted-foreground">支持点击、多选或拖拽，图片只在浏览器本地处理</span>
      </span>
      <input className="sr-only" type="file" accept="image/png,image/jpeg,image/webp" multiple
        onChange={(event) => {
          onFilesSelected(Array.from(event.target.files ?? []))
          event.target.value = ""
        }} />
    </label>
  )
}

function JobList({ jobs, selectedId, onSelectJob }: Pick<
  FileDropzoneProps, "jobs" | "selectedId" | "onSelectJob"
>) {
  return (
    <div className="mt-3 grid content-start auto-rows-[4.25rem] gap-2 xl:min-h-0 xl:flex-1 xl:overflow-y-auto xl:overscroll-contain xl:pr-1 xl:[scrollbar-gutter:stable]">
      {jobs.map((job) => (
        <button key={job.id} type="button" onClick={() => onSelectJob(job.id)}
          className={cn(
            "flex h-[4.25rem] w-full min-w-0 items-center gap-3 overflow-hidden rounded-lg border p-2 text-left transition hover:bg-muted/50",
            selectedId === job.id && "border-foreground bg-muted",
          )}>
          <img src={job.previewUrl} alt="" width={48} height={48}
            className="size-12 shrink-0 rounded-md object-cover" loading="lazy" />
          <span className="min-w-0 flex-1">
            <span className="block truncate text-sm font-medium">{job.name}</span>
            <span className="block text-xs text-muted-foreground">{job.width} x {job.height} · {labelStatus(job.status)}</span>
          </span>
          <ImagePlus className="size-4 shrink-0 text-muted-foreground" />
        </button>
      ))}
    </div>
  )
}

function labelStatus(status: ImageJob["status"]) {
  if (status === "processing") return "处理中"
  if (status === "done") return "已生成"
  if (status === "error") return "失败"
  return "待处理"
}
