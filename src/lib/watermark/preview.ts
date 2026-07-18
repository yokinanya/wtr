export type PreviewSize = Readonly<{ width: number; height: number }>

export function fitPreviewSize(
  image: PreviewSize,
  container: PreviewSize,
): PreviewSize | undefined {
  if (image.width <= 0 || image.height <= 0 || container.width <= 0 || container.height <= 0) {
    return undefined
  }
  const scale = Math.min(container.width / image.width, container.height / image.height, 1)
  return {
    width: Math.max(1, Math.floor(image.width * scale)),
    height: Math.max(1, Math.floor(image.height * scale)),
  }
}
