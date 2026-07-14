import type { EmbeddedWatermark } from "./robust"

type WorkerResponse =
  | Readonly<{ ok: true; result: EmbeddedWatermark }>
  | Readonly<{ ok: false; error: string }>

export function embedInWorker(
  image: ImageData,
  masterKey: Uint8Array,
  signal?: AbortSignal,
): Promise<EmbeddedWatermark> {
  if (signal?.aborted) return Promise.reject(new DOMException("处理已取消。", "AbortError"))
  const worker = new Worker(
    new URL("../../workers/watermark.worker.ts", import.meta.url),
    { type: "module" },
  )

  return new Promise((resolve, reject) => {
    const abort = () => finish(() => reject(new DOMException("处理已取消。", "AbortError")))
    const finish = (complete: () => void) => {
      signal?.removeEventListener("abort", abort)
      worker.terminate()
      complete()
    }

    worker.onmessage = (event: MessageEvent<WorkerResponse>) => {
      const response = event.data
      if (response.ok) finish(() => resolve(response.result))
      else finish(() => reject(new Error(response.error)))
    }
    worker.onerror = (event) => finish(() => reject(new Error(event.message)))
    signal?.addEventListener("abort", abort, { once: true })
    worker.postMessage({ image, masterKey }, [image.data.buffer])
  })
}
