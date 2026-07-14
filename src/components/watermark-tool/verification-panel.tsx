"use client"

import { CheckCircle2, CircleMinus, SearchCheck, XCircle } from "lucide-react"
import { useState } from "react"

import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { verifyEvidence, type VerificationReport } from "@/lib/proof/verify"
import { getWatermarkFont } from "@/lib/watermark/fonts"

export function VerificationPanel() {
  const [image, setImage] = useState<File>()
  const [proof, setProof] = useState<File>()
  const [publicKey, setPublicKey] = useState<File>()
  const [privateKey, setPrivateKey] = useState<File>()
  const [report, setReport] = useState<VerificationReport>()
  const [error, setError] = useState<string>()
  const [isVerifying, setIsVerifying] = useState(false)

  async function handleVerify() {
    if (!image || !proof || !publicKey) {
      setError("请同时选择待验证图片、公开证明和作者公钥。")
      return
    }
    setError(undefined)
    setReport(undefined)
    setIsVerifying(true)
    try {
      setReport(await verifyEvidence({
        imageFile: image,
        proofText: await proof.text(),
        publicKeyText: await publicKey.text(),
        privateKeyText: privateKey ? await privateKey.text() : undefined,
      }))
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : String(caught))
    } finally {
      setIsVerifying(false)
    }
  }

  return (
    <section className="min-w-0 rounded-lg border bg-card p-4 shadow-sm xl:h-full xl:min-h-0 xl:overflow-y-auto xl:overscroll-contain xl:[scrollbar-gutter:stable]">
      <div>
        <h2 className="text-lg font-semibold">来源验证</h2>
        <p className="text-sm text-muted-foreground">公钥验证作者与签名；作者可选用私钥在本地检测隐水印</p>
      </div>
      <div className="mt-4 grid gap-3 md:grid-cols-2 lg:grid-cols-4">
        <FileField id="verify-image" label="待验证图片" accept="image/png,image/jpeg,image/webp" file={image} onChange={setImage} />
        <FileField id="verify-proof" label="公开证明" accept="application/json,.json" file={proof} onChange={setProof} />
        <FileField id="verify-public-key" label="作者公钥" accept="application/json,.json" file={publicKey} onChange={setPublicKey} />
        <FileField id="verify-private-key" label="作者私钥（可选）" accept="application/json,.json" file={privateKey} onChange={setPrivateKey} />
      </div>
      <div className="mt-4 flex items-center gap-3">
        <Button onClick={handleVerify} disabled={isVerifying}>
          <SearchCheck className="size-4" />{isVerifying ? "验证中" : "开始验证"}
        </Button>
        {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
      </div>
      {report && <ReportGrid report={report} />}
    </section>
  )
}

function FileField(props: Readonly<{
  id: string
  label: string
  accept: string
  file?: File
  onChange: (file?: File) => void
}>) {
  return (
    <div className="grid gap-2">
      <Label htmlFor={props.id}>{props.label}</Label>
      <Input id={props.id} type="file" accept={props.accept} onChange={(event) => props.onChange(event.target.files?.[0])} />
      <span className="truncate text-xs text-muted-foreground">{props.file?.name ?? "未选择"}</span>
    </div>
  )
}

function ReportGrid({ report }: Readonly<{ report: VerificationReport }>) {
  const checks = [
    ["隐水印", report.hiddenWatermark],
    ["作者签名", report.signature],
    ["可信时间", report.timestamp],
    ["原文件哈希", report.outputHash],
    ["感知指纹", report.fingerprint],
  ] as const
  return (
    <div className="mt-4 grid gap-4">
      <ProofSummaryPanel report={report} />
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
        {checks.map(([label, check]) => (
          <div key={label} className="rounded-lg border bg-background/60 p-3">
            <div className="flex items-center gap-2 text-sm font-medium">
              <CheckIcon status={check.status} />
              {label}
            </div>
            <p className="mt-2 text-xs text-muted-foreground">{check.detail}</p>
          </div>
        ))}
      </div>
    </div>
  )
}

function ProofSummaryPanel({ report }: Readonly<{ report: VerificationReport }>) {
  const proof = report.proof
  const font = getWatermarkFont(proof.marking.font)
  const output = `${proof.output.format.replace("image/", "").toUpperCase()} · ${proof.output.width} × ${proof.output.height}`
  return (
    <div className="rounded-lg border bg-background/60 p-4">
      <h3 className="text-sm font-medium">证明摘要</h3>
      <dl className="mt-3 grid gap-3 text-sm sm:grid-cols-2">
        <SummaryItem label="公钥声明作者" value={authorLabel(report)} />
        <SummaryItem label="签名时间" value={proof.signedAt} />
        <SummaryItem label="作品标识" value={proof.assetId} code />
        <SummaryItem label="输出文件" value={output} />
        <SummaryItem label="可见标记" value={proof.marking.text} />
        <SummaryItem label="标记样式" value={`${font.label} · ${proof.marking.fontWeight} · ${proof.marking.autoWrap ? "自动换行" : "手动换行"}`} />
        <SummaryItem label="作品说明" value={proof.workStatement || "未填写"} />
      </dl>
      <TechnicalDetails report={report} />
    </div>
  )
}

function TechnicalDetails({ report }: Readonly<{ report: VerificationReport }>) {
  const proof = report.proof
  return (
    <details className="mt-4 border-t pt-3 text-xs">
      <summary className="cursor-pointer text-muted-foreground">技术信息</summary>
      <dl className="mt-3 grid gap-3">
        <SummaryItem label="隐水印算法" value={proof.algorithm} code />
        <SummaryItem label="原图 SHA-256" value={proof.sourceSha256} code />
        <SummaryItem label="输出 SHA-256" value={proof.output.sha256} code />
        <SummaryItem label="公钥指纹" value={proof.publicKeyFingerprint} code />
        <SummaryItem label="RFC 3161" value={proof.hasTimestamp ? "证明包含时间戳令牌" : "证明未包含时间戳令牌"} />
      </dl>
    </details>
  )
}

function SummaryItem(props: Readonly<{ label: string; value: string; code?: boolean }>) {
  const className = `mt-1 whitespace-pre-wrap break-all text-foreground ${props.code ? "font-mono text-xs" : ""}`
  return <div><dt className="text-xs text-muted-foreground">{props.label}</dt><dd className={className}>{props.value}</dd></div>
}

function authorLabel(report: VerificationReport): string {
  return report.author.email ? `${report.author.creator} · ${report.author.email}` : report.author.creator
}

function CheckIcon({ status }: Readonly<{ status: VerificationReport["signature"]["status"] }>) {
  if (status === "valid") return <CheckCircle2 className="size-4 text-emerald-600" />
  if (status === "skipped") return <CircleMinus className="size-4 text-muted-foreground" />
  return <XCircle className="size-4 text-destructive" />
}
