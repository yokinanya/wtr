import { embedRobustWatermark } from "@/lib/watermark/robust"

type WorkerRequest = Readonly<{
  image: ImageData
  masterKey: Uint8Array
}>

const workerScope = self as unknown as {
  onmessage: ((event: MessageEvent<WorkerRequest>) => void) | null
  postMessage: (message: unknown, transfer?: Transferable[]) => void
}

workerScope.onmessage = async (event: MessageEvent<WorkerRequest>) => {
  try {
    const result = await embedRobustWatermark(event.data.image, event.data.masterKey)
    workerScope.postMessage({ ok: true, result }, [
      result.image.data.buffer as ArrayBuffer,
      result.assetId.buffer as ArrayBuffer,
      result.perAssetKey.buffer as ArrayBuffer,
    ])
  } catch (error) {
    workerScope.postMessage({
      ok: false,
      error: error instanceof Error ? error.message : String(error),
    })
  }
}
