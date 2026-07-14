"use client"

import { ToolPage } from "./tool-page"
import { VerificationPanel } from "./verification-panel"

export function VerificationTool() {
  return <ToolPage current="verify"><div className="min-w-0 xl:min-h-0 xl:flex-1"><VerificationPanel /></div></ToolPage>
}
