import { expect, it } from "vitest"

import { getMarkerSize } from "./marker"

it("adapts text size to the image while keeping practical bounds", () => {
  expect(getMarkerSize(400, 300, 1)).toBe(18)
  expect(getMarkerSize(1920, 1080, 1)).toBe(35)
  expect(getMarkerSize(8000, 4000, 1)).toBe(96)
})

it("applies the per-image scale after automatic sizing", () => {
  expect(getMarkerSize(1920, 1080, 0.7)).toBe(24)
  expect(getMarkerSize(1920, 1080, 1.8)).toBe(62)
})