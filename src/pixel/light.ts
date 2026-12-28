import { type Ink, Paper, ink, mix } from './paper.ts'

type Rgb = readonly [number, number, number]

interface Moment {
  hour: number
  /** What the room's own light does to every colour. */
  tint: Rgb
  sky: readonly [string, string, string]
  sun: number
  lamp: number
  screen: number
}

const NIGHT = {
  tint: [0.36, 0.38, 0.62],
  sky: ['#10132b', '#191d3d', '#262a50'],
  sun: 0,
  lamp: 0.55,
  screen: 0.3,
} as const

const DAY: readonly Moment[] = [
  { hour: 0, ...NIGHT },
  { hour: 5, ...NIGHT },
  {
    hour: 6.5,
    tint: [0.74, 0.68, 0.8],
    sky: ['#5a6aa5', '#d99aa0', '#f3c7a1'],
    sun: 0,
    lamp: 0,
    screen: 0,
  },
  {
    hour: 8.5,
    tint: [1, 0.98, 0.95],
    sky: ['#7fb4dc', '#a5cde6', '#d3e6ea'],
    sun: 0.8,
    lamp: 0,
    screen: 0.1,
  },
  {
    hour: 13,
    tint: [1.02, 1, 0.98],
    sky: ['#6fabda', '#97c6e6', '#c5dfea'],
    sun: 1,
    lamp: 0,
    screen: 0.1,
  },
  {
    hour: 16.5,
    tint: [1.02, 0.95, 0.86],
    sky: ['#7ba6cc', '#bcc9d2', '#f0d9b0'],
    sun: 0.9,
    lamp: 0,
    screen: 0.15,
  },
  {
    hour: 18,
    tint: [0.86, 0.7, 0.72],
    sky: ['#4a4f8a', '#b8708a', '#f0a26c'],
    sun: 0,
    lamp: 0.6,
    screen: 0.4,
  },
  {
    hour: 19.5,
    tint: [0.52, 0.5, 0.7],
    sky: ['#171a3a', '#23284f', '#3a3c66'],
    sun: 0,
    lamp: 1,
    screen: 0.7,
  },
  { hour: 22.5, ...NIGHT, lamp: 0.95, screen: 0.6 },
  { hour: 24, ...NIGHT },
]

export interface Light {
  tint: Rgb
  sky: readonly [Ink, Ink, Ink]
  sun: number
  lamp: number
  screen: number
  /** Where the patch of sun has wandered to, -1 in the morning and 1 in the evening. */
  drift: number
  dark: boolean
}

export function lightAt(hour: number): Light {
  const next = Math.max(
    1,
    DAY.findIndex((moment) => moment.hour >= hour),
  )
  const [a, b] = [DAY[next - 1], DAY[next]]
  const share = (hour - a.hour) / (b.hour - a.hour)
  const blend = (x: number, y: number) => x + (y - x) * share
  return {
    tint: a.tint.map((value, i) => blend(value, b.tint[i])) as unknown as Rgb,
    sky: a.sky.map((color, i) => mix(ink(color), ink(b.sky[i]), share)) as unknown as Light['sky'],
    sun: blend(a.sun, b.sun),
    lamp: blend(a.lamp, b.lamp),
    screen: blend(a.screen, b.screen),
    drift: Math.max(-1, Math.min(1, (hour - 12.5) / 5)),
    dark: hour < 6 || hour >= 18.5,
  }
}

export interface Glow {
  x: number
  y: number
  reach: number
  color: Rgb
}

// A fixed grain that turns smooth falloff into the stepped edges pixel art has.
const GRAIN = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5]
const STEPS = 7

/** How much of each colour channel survives at every spot in the room. */
export class LightMap {
  private readonly width: number
  private readonly values: Float32Array

  constructor(width: number, height: number, tint: Rgb, glows: readonly Glow[]) {
    this.width = width
    this.values = new Float32Array(width * height * 3)
    for (let y = 0; y < height; y++) {
      for (let x = 0; x < width; x++) {
        const at = (y * width + x) * 3
        const light = [...tint]
        const grain = GRAIN[(y % 4) * 4 + (x % 4)] / 16
        for (const glow of glows) {
          const away = Math.hypot(x - glow.x, (y - glow.y) * 1.15) / glow.reach
          if (away >= 1) continue
          const strength = Math.floor((1 - away) ** 1.6 * STEPS + grain) / STEPS
          glow.color.forEach((value, i) => (light[i] += value * strength))
        }
        light.forEach((value, i) => (this.values[at + i] = Math.min(1.25, value)))
      }
    }
  }

  /** Puts a sheet into the room, lit the way that part of the room is. One colour may shine through. */
  lay(sheet: Paper, onto: Paper, left = 0, top = 0, shining: Ink = 0) {
    left = Math.round(left)
    top = Math.round(top)
    for (let row = 0; row < sheet.height; row++) {
      for (let column = 0; column < sheet.width; column++) {
        const color = sheet.px[row * sheet.width + column]
        const x = left + column
        const y = top + row
        if (!color || x < 0 || y < 0 || x >= onto.width || y >= onto.height) continue
        if (color === shining) {
          onto.px[y * onto.width + x] = color
          continue
        }
        const at = (y * this.width + x) * 3
        const channel = (shift: number, i: number) =>
          Math.min(255, Math.round(((color >>> shift) & 0xff) * this.values[at + i])) << shift
        onto.px[y * onto.width + x] =
          (0xff000000 | channel(0, 0) | channel(8, 1) | channel(16, 2)) >>> 0
      }
    }
  }
}
