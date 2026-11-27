import { afterEach, expect, it, vi } from "vitest"

import { drawTiledMarker } from "./tiled"

const options = { text: "© 作者\n禁止转载", opacity: 0.16, scale: 1, font: "sans" as const, fontWeight: 500, color: "#0ea5e9" }

function makeContext() {
  return {
    save: vi.fn(), restore: vi.fn(), translate: vi.fn(), rotate: vi.fn(), fillText: vi.fn(),
    measureText: vi.fn(() => ({ width: 50, actualBoundingBoxAscent: 8, actualBoundingBoxDescent: 2 })),
  } as unknown as CanvasRenderingContext2D
}

afterEach(() => vi.unstubAllGlobals())

it("draws the same rotated text across the image at the reference density", async () => {
  vi.stubGlobal("document", { fonts: { load: vi.fn().mockResolvedValue([{}]) } })
  const context = makeContext()
  await drawTiledMarker(context, 700, 700, options)
  expect(context.fillText).toHaveBeenCalledTimes(80)
  expect(context.fillText).toHaveBeenCalledWith("© 作者 禁止转载", 0, 0)
  expect(context.rotate).toHaveBeenCalledWith(-Math.PI / 6)
  expect(context.globalAlpha).toBe(0.16)
})

it("does not draw a stale asynchronous preview", async () => {
  vi.stubGlobal("document", { fonts: { load: vi.fn().mockResolvedValue([{}]) } })
  const context = makeContext()
  await drawTiledMarker(context, 700, 700, options, () => false)
  expect(context.fillText).not.toHaveBeenCalled()
})
