"use client"

import Link from "next/link"

import { Button } from "@/components/ui/button"

import { ThemeToggle } from "./theme-toggle"

type ToolPageProps = Readonly<{
  current: "watermark" | "verify"
  children: React.ReactNode
}>

export function ToolPage({ current, children }: ToolPageProps) {
  return (
    <main className="min-h-dvh overflow-x-hidden bg-[radial-gradient(circle_at_top_left,rgba(20,184,166,.14),transparent_32%),linear-gradient(135deg,#fffaf2_0%,#f7faf9_52%,#eef6ff_100%)] px-4 py-4 text-foreground dark:bg-[linear-gradient(135deg,#101513_0%,#151923_52%,#0d1117_100%)] sm:px-6 lg:px-8 xl:h-dvh xl:overflow-hidden">
      <div className="mx-auto flex w-full max-w-7xl min-w-0 flex-col gap-4 xl:h-full xl:min-h-0">
        <header className="flex shrink-0 flex-wrap items-center justify-between gap-3">
          <h1 className="sr-only">{current === "watermark" ? "添加水印" : "来源验证"}</h1>
          <nav className="flex min-w-0 gap-2" aria-label="工具页面">
            <Button variant={current === "watermark" ? "default" : "outline"} asChild>
              <Link href="/" aria-current={current === "watermark" ? "page" : undefined}>添加水印</Link>
            </Button>
            <Button variant={current === "verify" ? "default" : "outline"} asChild>
              <Link href="/verify" aria-current={current === "verify" ? "page" : undefined}>来源验证</Link>
            </Button>
          </nav>
          <ThemeToggle />
        </header>
        {children}
      </div>
    </main>
  )
}
