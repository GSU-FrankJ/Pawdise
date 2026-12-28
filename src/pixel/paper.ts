/** A colour packed the way canvas image data stores it. 0 means nothing there. */
export type Ink = number

export type Point = readonly [x: number, y: number]

export function ink(hex: string): Ink {
  const value = parseInt(hex.slice(1), 16)
  return (0xff000000 | ((value & 0xff) << 16) | (value & 0xff00) | (value >> 16)) >>> 0
}

export function mix(from: Ink, to: Ink, share: number): Ink {
  const part = (shift: number) => {
    const a = (from >>> shift) & 0xff
    const b = (to >>> shift) & 0xff
    return Math.round(a + (b - a) * share) << shift
  }
  return (0xff000000 | part(16) | part(8) | part(0)) >>> 0
}

/** A small sheet of hard-edged pixels. Nothing here is ever smoothed. */
export class Paper {
  readonly width: number
  readonly height: number
  readonly px: Uint32Array<ArrayBuffer>
  /** While on, paint only lands where something is already painted. */
  private onlyOver = false

  constructor(width: number, height: number) {
    this.width = width
    this.height = height
    this.px = new Uint32Array(width * height)
  }

  at(x: number, y: number): Ink {
    return x < 0 || y < 0 || x >= this.width || y >= this.height ? 0 : this.px[y * this.width + x]
  }

  dot(x: number, y: number, color: Ink) {
    x = Math.floor(x)
    y = Math.floor(y)
    if (x < 0 || y < 0 || x >= this.width || y >= this.height) return this
    const i = y * this.width + x
    if (!this.onlyOver || this.px[i]) this.px[i] = color
    return this
  }

  rect(x: number, y: number, width: number, height: number, color: Ink) {
    for (let row = 0; row < height; row++) {
      for (let column = 0; column < width; column++) this.dot(x + column, y + row, color)
    }
    return this
  }

  ellipse(cx: number, cy: number, rx: number, ry: number, color: Ink) {
    for (let y = Math.floor(cy - ry); y <= cy + ry; y++) {
      for (let x = Math.floor(cx - rx); x <= cx + rx; x++) {
        if (((x + 0.5 - cx) / rx) ** 2 + ((y + 0.5 - cy) / ry) ** 2 <= 1) this.dot(x, y, color)
      }
    }
    return this
  }

  shape(points: readonly Point[], color: Ink) {
    const ys = points.map(([, y]) => y)
    for (let y = Math.floor(Math.min(...ys)); y <= Math.max(...ys); y++) {
      const crossings: number[] = []
      points.forEach(([x1, y1], i) => {
        const [x2, y2] = points[(i + 1) % points.length]
        if (y1 <= y + 0.5 !== y2 <= y + 0.5) {
          crossings.push(x1 + ((y + 0.5 - y1) / (y2 - y1)) * (x2 - x1))
        }
      })
      crossings.sort((a, b) => a - b)
      for (let i = 0; i + 1 < crossings.length; i += 2) {
        for (let x = Math.ceil(crossings[i] - 0.5); x + 0.5 <= crossings[i + 1]; x++) {
          this.dot(x, y, color)
        }
      }
    }
    return this
  }

  /** A brush pulled along a smooth line through the points, from one thickness to another. */
  stroke(points: readonly Point[], color: Ink, thick = 1, thin = thick) {
    const last = points.length - 1
    const steps = 24 * last
    for (let step = 0; step <= steps; step++) {
      const along = (step / steps) * last
      const i = Math.min(last - 1, Math.floor(along))
      const t = along - i
      const at = (k: number) => points[Math.max(0, Math.min(last, k))]
      const blend = (axis: 0 | 1) => {
        const [a, b, c, d] = [at(i - 1)[axis], at(i)[axis], at(i + 1)[axis], at(i + 2)[axis]]
        return (
          0.5 *
          (2 * b +
            (c - a) * t +
            (2 * a - 5 * b + 4 * c - d) * t * t +
            (3 * b - a - 3 * c + d) * t * t * t)
        )
      }
      const size = thick + (thin - thick) * (step / steps)
      const [x, y] = [blend(0), blend(1)]
      if (size <= 1) this.dot(x, y, color)
      else this.ellipse(x, y, size / 2, size / 2, color)
    }
    return this
  }

  /** Draws letters as pixels, one letter per colour. */
  stamp(rows: readonly string[], x: number, y: number, colors: Record<string, Ink>) {
    rows.forEach((row, dy) => {
      ;[...row].forEach((letter, dx) => {
        const color = colors[letter]
        if (color) this.dot(x + dx, y + dy, color)
      })
    })
    return this
  }

  draw(other: Paper, x: number, y: number) {
    x = Math.round(x)
    y = Math.round(y)
    for (let row = 0; row < other.height; row++) {
      for (let column = 0; column < other.width; column++) {
        const color = other.px[row * other.width + column]
        if (color) this.dot(x + column, y + row, color)
      }
    }
    return this
  }

  /** Paints on top of what is there without growing past its edge. */
  over(paint: (paper: this) => void) {
    this.onlyOver = true
    paint(this)
    this.onlyOver = false
    return this
  }

  recolor(change: (color: Ink, x: number, y: number) => Ink) {
    const before = this.px.slice()
    before.forEach((color, i) => {
      if (!color) return
      this.px[i] = change(color, i % this.width, Math.floor(i / this.width))
    })
    return this
  }

  outline(color: Ink) {
    const before = this.px.slice()
    const solid = (x: number, y: number) =>
      x >= 0 && y >= 0 && x < this.width && y < this.height && before[y * this.width + x] !== 0
    before.forEach((value, i) => {
      if (value) return
      const x = i % this.width
      const y = Math.floor(i / this.width)
      if (solid(x - 1, y) || solid(x + 1, y) || solid(x, y - 1) || solid(x, y + 1)) {
        this.px[i] = color
      }
    })
    return this
  }

  mirrored() {
    const out = new Paper(this.width, this.height)
    this.px.forEach((color, i) => {
      out.px[i + this.width - 1 - 2 * (i % this.width)] = color
    })
    return out
  }

  /** Turned upside down by half a turn, so left and right swap as well. */
  turned() {
    const out = new Paper(this.width, this.height)
    this.px.forEach((color, i) => {
      out.px[this.px.length - 1 - i] = color
    })
    return out
  }
}
