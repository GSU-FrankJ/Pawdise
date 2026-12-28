import { Paper } from './paper.ts'

type Rgb = [number, number, number]

const COLOURS = 7

const away = (a: Rgb, b: Rgb) => (a[0] - b[0]) ** 2 + (a[1] - b[1]) ** 2 + (a[2] - b[2]) ** 2
const light = ([r, g, b]: Rgb) => 0.3 * r + 0.59 * g + 0.11 * b

/** A square photo boiled down to a few pixels in a few flat colours. */
export function miniature(rgba: Uint8ClampedArray, side: number, size: number): Paper {
  const block = side / size
  const pixels: Rgb[] = Array.from({ length: size * size }, (_, i) => {
    const sum: Rgb = [0, 0, 0]
    const left = Math.floor((i % size) * block)
    const top = Math.floor(Math.floor(i / size) * block)
    const step = Math.max(1, Math.floor(block))
    for (let y = top; y < top + step; y++) {
      for (let x = left; x < left + step; x++) {
        for (const c of [0, 1, 2]) sum[c] += rgba[(y * side + x) * 4 + c]
      }
    }
    return sum.map((value) => value / step ** 2) as Rgb
  })
  const flat = flatten(stretch(pixels))
  const paper = new Paper(size, size)
  flat.forEach(([r, g, b], i) => (paper.px[i] = (0xff000000 | (b << 16) | (g << 8) | r) >>> 0))
  return paper
}

/** Averaging turns everything grey, so the darkest and the lightest are pulled apart again. */
function stretch(pixels: Rgb[]): Rgb[] {
  const levels = pixels.map(light).sort((a, b) => a - b)
  const dark = levels[Math.floor(levels.length * 0.03)]
  const bright = levels[Math.floor(levels.length * 0.97)]
  const gain = Math.min(2, 205 / Math.max(1, bright - dark))
  return pixels.map((pixel) => {
    const old = light(pixel)
    const level = 34 + (old - dark) * gain
    return pixel.map((value) =>
      Math.max(0, Math.min(255, level + (value - old) * 1.35 * Math.sqrt(gain))),
    ) as Rgb
  })
}

/** Finds the few colours that say the most, and uses nothing else. */
function flatten(pixels: Rgb[]): Rgb[] {
  const colours: Rgb[] = [pixels[0]]
  while (colours.length < COLOURS) {
    const lost = pixels.map((pixel) => Math.min(...colours.map((colour) => away(pixel, colour))))
    colours.push(pixels[lost.indexOf(Math.max(...lost))])
  }
  const nearest = (pixel: Rgb) => {
    const distances = colours.map((colour) => away(pixel, colour))
    return distances.indexOf(Math.min(...distances))
  }
  for (let round = 0; round < 8; round++) {
    const groups = colours.map((): Rgb[] => [])
    for (const pixel of pixels) groups[nearest(pixel)].push(pixel)
    groups.forEach((group, i) => {
      if (!group.length) return
      colours[i] = [0, 1, 2].map(
        (c) => group.reduce((sum, pixel) => sum + pixel[c], 0) / group.length,
      ) as Rgb
    })
  }
  return pixels.map((pixel) => colours[nearest(pixel)].map(Math.round) as Rgb)
}
