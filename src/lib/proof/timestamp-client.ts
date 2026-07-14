import { bytesToHex } from "../watermark/bytes"
import { sha256 } from "./crypto"

type TimestampResponse = Readonly<{
  token?: string
  error?: string
}>

export async function requestTimestamp(value: string, signal?: AbortSignal): Promise<string> {
  const digest = bytesToHex(await sha256(value))
  const response = await fetch("/api/timestamp", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ digest }),
    signal,
  })
  const body = await readResponse(response)
  if (!response.ok || !body.token) {
    throw new Error(body.error ?? `时间戳服务返回 HTTP ${response.status}。`)
  }
  return body.token
}

export async function verifyTimestamp(value: string, token: string): Promise<void> {
  const digest = bytesToHex(await sha256(value))
  const response = await fetch("/api/timestamp", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ digest, token }),
  })
  const body = await readResponse(response) as TimestampResponse & { valid?: boolean }
  if (!response.ok || !body.valid) {
    throw new Error(body.error ?? "RFC 3161 时间戳验证失败。")
  }
}

async function readResponse(response: Response): Promise<TimestampResponse> {
  try {
    return await response.json() as TimestampResponse
  } catch (error) {
    throw new Error("时间戳服务返回了无效 JSON。", { cause: error })
  }
}
