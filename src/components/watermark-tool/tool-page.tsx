"use client"

import { ThemeToggle } from "./theme-toggle"

type ToolPageProps = Readonly<{ children: React.ReactNode }>

export function ToolPage({ children }: ToolPageProps) {
  return <main className="min-h-dvh overflow-x-hidden bg-[radial-gradient(circle_at_top_left,rgba(20,184,166,.14),transparent_32%),linear-gradient(135deg,#fffaf2_0%,#f7faf9_52%,#eef6ff_100%)] px-4 py-4 text-foreground dark:bg-[linear-gradient(135deg,#101513_0%,#151923_52%,#0d1117_100%)] sm:px-6 lg:px-8 xl:h-dvh xl:overflow-hidden">
    <div className="mx-auto flex w-full max-w-7xl min-w-0 flex-col gap-4 xl:h-full xl:min-h-0">
      <header className="flex shrink-0 items-center justify-between gap-3">
        <h1 className="text-lg font-semibold">WTR 图片水印工具</h1>
        <ThemeToggle />
      </header>
      {children}
    </div>
  </main>
}
