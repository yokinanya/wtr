/** @vitest-environment happy-dom */

import { expect, it } from "vitest"

import {
  getStampDimensions,
  getStampFrame,
  MAX_STAMP_BYTES,
  parseStampFile,
  sanitizeSvg,
} from "./stamp"

const SAFE_SVG = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 200 100">
  <defs>
    <linearGradient id="paint"><stop offset="0" stop-color="#000" stop-opacity=".5"/></linearGradient>
    <clipPath id="clip"><circle cx="50" cy="50" r="40"/></clipPath>
  </defs>
  <g transform="translate(2 3)" opacity=".8" clip-path="url(#clip)">
    <path d="M0 0h100v100z" fill="url(#paint)"/>
  </g>
</svg>`

it("accepts and normalizes a static SVG stamp", () => {
  const result = sanitizeSvg(SAFE_SVG)
  expect(result.aspectRatio).toBe(2)
  expect(result.content).toContain('viewBox="0 0 200 100"')
  expect(result.content).toContain('width="200"')
  expect(result.content).toContain('clip-path="url(#clip)"')
})

it("derives a viewBox from positive pixel dimensions", () => {
  const result = sanitizeSvg('<svg xmlns="http://www.w3.org/2000/svg" width="80px" height="120"><rect width="80" height="120"/></svg>')
  expect(result.aspectRatio).toBeCloseTo(2 / 3)
  expect(result.content).toContain('viewBox="0 0 80 120"')
})

it.each([
  ["doctype", '<!DOCTYPE svg><svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1 1"/>'],
  ["script", '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1 1"><script/></svg>'],
  ["event", '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1 1"><path onclick="run()"/></svg>'],
  ["foreignObject", '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1 1"><foreignObject/></svg>'],
  ["animation", '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1 1"><animate/></svg>'],
  ["image", '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1 1"><image href="data:image/png,x"/></svg>'],
  ["external href", '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1 1"><use href="https://example.com/a.svg#x"/></svg>'],
  ["external url", '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1 1"><path fill="url(https://example.com/a.svg#x)"/></svg>'],
  ["unsafe style", '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1 1"><path style="filter:blur(1px)"/></svg>'],
  ["missing dimensions", '<svg xmlns="http://www.w3.org/2000/svg"><path d="M0 0h1v1z"/></svg>'],
  ["malformed XML", '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1 1"><path></svg>'],
])("rejects unsafe or invalid SVG content: %s", (_label, source) => {
  expect(() => sanitizeSvg(source)).toThrow()
})

it("rejects watermark graphics larger than 2 MiB", async () => {
  const file = new File([new Uint8Array(MAX_STAMP_BYTES + 1).buffer], "large.svg", { type: "image/svg+xml" })
  await expect(parseStampFile(file)).rejects.toThrow("2 MiB")
})

it("requires an SVG or PNG MIME type or file extension", async () => {
  const file = new File([SAFE_SVG], "stamp.txt", { type: "text/plain" })
  await expect(parseStampFile(file)).rejects.toThrow("SVG 或 PNG")
})

it("accepts a PNG Logo and reads its aspect ratio", async () => {
  const file = new File([pngHeader(320, 160).buffer as ArrayBuffer], "logo.png", { type: "image/png" })
  const result = await parseStampFile(file)
  expect(result.format).toBe("png")
  expect(result.aspectRatio).toBe(2)
  expect(result.blob.type).toBe("image/png")
})

it("rejects a PNG Logo with an invalid signature", async () => {
  const file = new File([new Uint8Array(24).buffer], "logo.png", { type: "image/png" })
  await expect(parseStampFile(file)).rejects.toThrow("签名无效")
})

it("fits stamps within adaptive canvas width and height limits", () => {
  expect(getStampDimensions(1200, 800, 2, 1)).toEqual({ width: 288, height: 144 })
  expect(getStampDimensions(1200, 800, 0.5, 1)).toEqual({ width: 80, height: 160 })
  expect(getStampDimensions(800, 1200, 2, 1)).toEqual({ width: 192, height: 96 })
})

it("clamps the stamp frame inside the canvas margin", () => {
  const frame = getStampFrame({ width: 1000, height: 500 }, {
    stamp: {
      name: "stamp.svg", format: "svg", blob: new Blob([SAFE_SVG]),
      aspectRatio: 2, previewUrl: "blob:test",
    },
    scale: 1,
    placement: { x: 0, y: 0, color: "#111827" },
  })
  expect(frame).toEqual({ x: 130, y: 80, width: 200, height: 100 })
})

function pngHeader(width: number, height: number): Uint8Array {
  const bytes = new Uint8Array(24)
  bytes.set([137, 80, 78, 71, 13, 10, 26, 10])
  bytes.set([73, 72, 68, 82], 12)
  const view = new DataView(bytes.buffer)
  view.setUint32(16, width)
  view.setUint32(20, height)
  return bytes
}
