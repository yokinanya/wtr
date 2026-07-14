import * as asn1js from "asn1js"
import {
  Certificate,
  MessageImprint,
  PKIStatus,
  SignedData,
  TSTInfo,
  TimeStampReq,
  TimeStampResp,
  getRandomValues,
} from "pkijs"
import { toArrayBuffer } from "@/lib/watermark/bytes"

const DIGEST_PATTERN = /^[a-f0-9]{64}$/
const NONCE_BYTES = 16

export const runtime = "nodejs"

export async function POST(request: Request): Promise<Response> {
  try {
    const input = await readInput(request)
    const trustedCerts = readTrustedCertificates()
    if (input.token) {
      const raw = decodeToken(input.token)
      await validateTimestampResponse({ raw, digest: input.digest, trustedCerts })
      return Response.json({ valid: true })
    }
    const tsaUrl = requireEnvironment("TSA_URL")
    const query = await createTimestampQuery(input.digest)
    const response = await fetch(tsaUrl, {
      method: "POST",
      headers: {
        accept: "application/timestamp-reply",
        "content-type": "application/timestamp-query",
      },
      body: query.der,
      cache: "no-store",
    })
    if (!response.ok) throw new Error(`TSA 返回 HTTP ${response.status}。`)
    const raw = await response.arrayBuffer()
    await validateTimestampResponse({ raw, digest: input.digest, nonce: query.nonce, trustedCerts })
    return Response.json({ token: Buffer.from(raw).toString("base64") })
  } catch (error) {
    const message = error instanceof Error ? error.message : "时间戳请求失败。"
    return Response.json({ error: message }, { status: 502 })
  }
}

async function readInput(request: Request) {
  const body: unknown = await request.json()
  const digest = (body as { digest?: unknown } | null)?.digest
  if (typeof digest !== "string" || !DIGEST_PATTERN.test(digest)) {
    throw new Error("digest 必须是 64 位小写十六进制 SHA-256。")
  }
  const token = (body as { token?: unknown } | null)?.token
  if (token !== undefined && typeof token !== "string") {
    throw new Error("token 必须是 Base64 字符串。")
  }
  return { digest: Uint8Array.from(Buffer.from(digest, "hex")), token }
}

async function createTimestampQuery(digest: Uint8Array) {
  const nonceBytes = new Uint8Array(NONCE_BYTES)
  getRandomValues(nonceBytes)
  const request = new TimeStampReq({
    version: 1,
    messageImprint: await MessageImprint.create("SHA-256", toArrayBuffer(digest)),
    certReq: true,
    nonce: new asn1js.Integer({ valueHex: nonceBytes.buffer }),
  })
  return { der: request.toSchema().toBER(), nonce: nonceBytes }
}

async function validateTimestampResponse(input: Readonly<{
  raw: ArrayBuffer
  digest: Uint8Array
  nonce?: Uint8Array
  trustedCerts: Certificate[]
}>): Promise<void> {
  const parsed = asn1js.fromBER(input.raw)
  if (parsed.offset === -1) throw new Error("TSA 返回了无效 ASN.1。")
  const response = new TimeStampResp({ schema: parsed.result })
  const granted = response.status.status === PKIStatus.granted
    || response.status.status === PKIStatus.grantedWithMods
  if (!granted) throw new Error(`TSA 拒绝请求，PKIStatus=${response.status.status}。`)
  const parameters = {
    signer: 0,
    trustedCerts: input.trustedCerts,
    data: toArrayBuffer(input.digest),
    checkChain: true,
  }
  const valid = await response.verify(parameters)
  if (!valid) throw new Error("TSA 的摘要、nonce、签名或证书链验证失败。")
  if (input.nonce) assertResponseNonce(response, input.nonce)
}

function decodeToken(token: string): ArrayBuffer {
  const bytes = Buffer.from(token, "base64")
  if (bytes.length === 0) throw new Error("时间戳 token 为空或 Base64 无效。")
  return toArrayBuffer(bytes)
}

function assertResponseNonce(response: TimeStampResp, expected: Uint8Array): void {
  if (!response.timeStampToken) throw new Error("TSA 响应缺少 TimeStampToken。")
  const signed = new SignedData({ schema: response.timeStampToken.content })
  const content = signed.encapContentInfo.eContent
  if (!content) throw new Error("TimeStampToken 缺少 TSTInfo。")
  const info = TSTInfo.fromBER(toArrayBuffer(content.valueBlock.valueHexView))
  if (!info.nonce) throw new Error("TSA 响应未回显请求 nonce。")
  const actual = new Uint8Array(info.nonce.valueBlock.valueHexView)
  if (!equalIntegerBytes(actual, expected)) throw new Error("TSA 响应 nonce 不匹配。")
}

function equalIntegerBytes(left: Uint8Array, right: Uint8Array): boolean {
  const normalizedLeft = left[0] === 0 ? left.slice(1) : left
  const normalizedRight = right[0] === 0 ? right.slice(1) : right
  if (normalizedLeft.length !== normalizedRight.length) return false
  return normalizedLeft.every((value, index) => value === normalizedRight[index])
}

function readTrustedCertificates(): Certificate[] {
  const encoded = requireEnvironment("TSA_TRUSTED_CERTIFICATES_BASE64")
  return encoded.split(",").map((value) => {
    const der = Buffer.from(value.trim(), "base64")
    if (der.length === 0) throw new Error("TSA 信任证书配置包含空值。")
    return Certificate.fromBER(der)
  })
}

function requireEnvironment(name: string): string {
  const value = process.env[name]?.trim()
  if (!value) throw new Error(`服务器未配置 ${name}。`)
  return value
}
