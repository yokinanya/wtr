import type { ImageWatermark } from "./types"

export const imageWatermarks: Array<{
  value: ImageWatermark
  label: string
  src: string
}> = [
  { value: "sampleBlack", label: "黑色", src: "/watermarks/sample_black.png" },
  { value: "sampleWhite", label: "白色", src: "/watermarks/sample_white.png" },
  { value: "samplePink", label: "粉色", src: "/watermarks/sample_pink.png" },
  { value: "sampleBlue", label: "蓝色", src: "/watermarks/sample_blue.png" },
]

export function getImageWatermarkSrc(value: ImageWatermark) {
  return imageWatermarks.find((watermark) => watermark.value === value)?.src ?? imageWatermarks[0].src
}