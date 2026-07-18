import { expect, it } from "vitest"

import { chooseMarkerColor, choosePlacement } from "./placement"

it("places a watermark in the bottom-right corner on an evenly lit image", () => {
  const image = solidImage(120, 80, 240)

  const placement = choosePlacement(image)
  expect(placement.x).toBeCloseTo(0.82, 2)
  expect(placement.y).toBeCloseTo(0.88, 2)
  expect(placement.color).toBe("#111827")
})

it("avoids a detailed bottom-right region", () => {
  const image = solidImage(120, 80, 220)
  for (let y = 56; y < image.height; y += 1) {
    for (let x = 74; x < image.width; x += 1) {
      const value = (x + y) % 2 === 0 ? 20 : 240
      setPixel(image, x, y, value)
    }
  }

  const placement = choosePlacement(image)
  expect(placement.x).toBeCloseTo(0.18, 2)
  expect(placement.y).toBeCloseTo(0.88, 2)
  expect(placement.color).toBe("#111827")
})

it("keeps the measured watermark footprint inside the image margin", () => {
  const image = solidImage(120, 80, 240)

  const placement = choosePlacement(image, { widthRatio: 0.6, heightRatio: 0.4 })

  expect(placement.x).toBeCloseTo(0.68, 2)
  expect(placement.y).toBeCloseTo(0.78, 2)
})

it("chooses a contrast color for the watermark's current region", () => {
  const image = solidImage(120, 80, 230)
  fillRegion(image, { left: 0, right: 60, top: 0, bottom: 80 }, 30)
  const footprint = { widthRatio: 0.2, heightRatio: 0.2 }

  expect(chooseMarkerColor(image, { x: 0.2, y: 0.5 }, footprint)).toBe("#f8fafc")
  expect(chooseMarkerColor(image, { x: 0.8, y: 0.5 }, footprint)).toBe("#111827")
})

it("finds a quiet area between the former fixed anchor points", () => {
  const image = solidImage(160, 100, 20)
  fillCheckerboard(image)
  fillRegion(image, { left: 30, right: 82, top: 28, bottom: 48 }, 220)

  const placement = choosePlacement(image)

  expect(placement.x).toBeCloseTo(0.3397, 2)
  expect(placement.y).toBeCloseTo(0.3733, 2)
  expect(placement.color).toBe("#111827")
})

function solidImage(width: number, height: number, value: number): ImageData {
  const data = new Uint8ClampedArray(width * height * 4)
  for (let index = 0; index < data.length; index += 4) {
    data[index] = value
    data[index + 1] = value
    data[index + 2] = value
    data[index + 3] = 255
  }
  return { width, height, data, colorSpace: "srgb" }
}

function setPixel(image: ImageData, x: number, y: number, value: number) {
  const index = (y * image.width + x) * 4
  image.data[index] = value
  image.data[index + 1] = value
  image.data[index + 2] = value
}

function fillCheckerboard(image: ImageData) {
  for (let y = 0; y < image.height; y += 1) {
    for (let x = 0; x < image.width; x += 1) {
      setPixel(image, x, y, (x + y) % 2 === 0 ? 20 : 240)
    }
  }
}

function fillRegion(
  image: ImageData,
  region: Readonly<{ left: number; right: number; top: number; bottom: number }>,
  value: number,
) {
  for (let y = region.top; y < region.bottom; y += 1) {
    for (let x = region.left; x < region.right; x += 1) setPixel(image, x, y, value)
  }
}