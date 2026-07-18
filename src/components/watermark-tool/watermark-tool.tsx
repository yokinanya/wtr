"use client"

import { FileDropzone } from "./file-dropzone"
import { ImagePreview } from "./image-preview"
import { SettingsPanel } from "./settings-panel"
import { ToolPage } from "./tool-page"
import { useWatermarkController } from "./use-watermark-controller"

export function WatermarkTool() {
  const controller = useWatermarkController()
  return (
    <ToolPage>
      {controller.message && <p role="alert" className="rounded-lg border border-destructive/30 bg-destructive/10 p-3 text-sm text-destructive">{controller.message}</p>}
      <div className="grid min-w-0 gap-4 xl:min-h-0 xl:flex-1 xl:grid-cols-[320px_minmax(0,1fr)_380px]">
        <FileDropzone jobs={controller.jobs} selectedId={controller.selectedJob?.id}
          isReading={controller.isReading} onFilesSelected={controller.handleFilesSelected}
          onSelectJob={controller.setSelectedId} onClear={controller.handleClear} />
        <ImagePreview job={controller.selectedJob} settings={controller.settings} stamp={controller.stamp}
          isRecalculating={controller.recalculatingId === controller.selectedJob?.id}
          isCalculatingColor={controller.calculatingColorId === controller.selectedJob?.id}
          onOverrideChange={controller.handleOverrideChange}
          onRecalculatePlacement={controller.handleRecalculatePlacement}
          onRecalculateColor={controller.handleRecalculateColor} />
        <SettingsPanel settings={controller.settings} stamp={controller.stamp} stampError={controller.stampError}
          jobCount={controller.jobs.length}
          processedCount={controller.processedCount} progress={controller.progress}
          isProcessing={controller.isProcessing} onStampFileChange={controller.handleStampFileChange}
          onReset={controller.handleReset}
          onChange={controller.handleSettingsChange} onGenerateAll={controller.handleGenerateAll}
          onDownloadAll={controller.handleDownloadAll} />
      </div>
    </ToolPage>
  )
}
