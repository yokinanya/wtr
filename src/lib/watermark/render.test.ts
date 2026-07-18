import { expect, it } from "vitest"

import { buildOutputName, resolveExportFormat } from "./render"

it("preserves supported source formats when requested", () => {
  expect(resolveExportFormat("image/png", "original")).toBe("image/png")
  expect(resolveExportFormat("image/jpeg", "original")).toBe("image/jpeg")
  expect(resolveExportFormat("image/webp", "original")).toBe("image/webp")
})

it("uses an explicitly selected export format", () => {
  expect(resolveExportFormat("image/png", "image/jpeg")).toBe("image/jpeg")
  expect(resolveExportFormat("image/jpeg", "image/webp")).toBe("image/webp")
})

it("rejects an unknown source format in preserve mode", () => {
  expect(() => resolveExportFormat("image/gif", "original"))
    .toThrow("无法识别源图片格式")
})

it("uses the correct extension for each encoded format", () => {
  expect(buildOutputName("photo.jpeg", "image/jpeg")).toBe("photo-watermarked.jpg")
  expect(buildOutputName("art.png", "image/png")).toBe("art-watermarked.png")
  expect(buildOutputName("image.webp", "image/webp")).toBe("image-watermarked.webp")
})