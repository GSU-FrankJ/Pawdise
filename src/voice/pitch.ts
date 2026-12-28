export interface Span {
  /** Seconds from the start of the recording. */
  start: number
  end: number
  /** Median fundamental frequency in Hz. */
  pitch: number
  /** How far it stands out from the background, in dB. */
  snr: number
  /** How much of its edges are quiet, 0 to 1. Someone talking right next to it lowers this. */
  alone: number
}

interface Frame {
  time: number
  pitch: number
  clarity: number
  level: number
}

const HOP = 0.01
const WINDOW = 0.048
const LONGEST_GAP = 0.05
const LONGEST_SLIP = 6

// People mostly talk below 260 Hz. A meow starts and ends near there but peaks well above it.
const EDGE_PITCH = 235
const CORE_PITCH = 290
const HIGHEST_PITCH = 1500
const LOWEST_PITCH = 80

const at = (sorted: number[], share: number) =>
  sorted[Math.min(sorted.length - 1, Math.floor(sorted.length * share))] ?? 0
const percentile = (values: number[], share: number) =>
  at(
    [...values].sort((a, b) => a - b),
    share,
  )
const median = (values: number[]) => percentile(values, 0.5)

/** Second-order high-pass, so rumble and hum do not hide the voice. */
export function highPass(x: Float32Array, sampleRate: number, cutoff: number) {
  const w = (2 * Math.PI * cutoff) / sampleRate
  const alpha = Math.sin(w) / Math.SQRT2
  const cos = Math.cos(w)
  const a0 = 1 + alpha
  const b0 = (1 + cos) / 2 / a0
  const b1 = -(1 + cos) / a0
  const a1 = (-2 * cos) / a0
  const a2 = (1 - alpha) / a0
  const out = new Float32Array(x.length)
  let x1 = 0
  let x2 = 0
  let y1 = 0
  let y2 = 0
  for (let i = 0; i < x.length; i++) {
    const y = b0 * x[i] + b1 * x1 + b0 * x2 - a1 * y1 - a2 * y2
    x2 = x1
    x1 = x[i]
    y2 = y1
    y1 = y
    out[i] = y
  }
  return out
}

/** McLeod pitch method: the first strong peak wins, which avoids octave mistakes. */
function pitchAt(x: Float32Array, from: number, size: number, sampleRate: number) {
  const shortest = Math.floor(sampleRate / HIGHEST_PITCH)
  const longest = Math.min(Math.floor(sampleRate / LOWEST_PITCH), Math.floor(size * 0.75))
  const score = new Float32Array(longest + 2)
  for (let lag = shortest - 1; lag <= longest + 1; lag++) {
    let match = 0
    let energy = 0
    for (let i = from; i < from + size - lag; i++) {
      match += x[i] * x[i + lag]
      energy += x[i] * x[i] + x[i + lag] * x[i + lag]
    }
    score[lag] = energy > 0 ? (2 * match) / energy : 0
  }
  let best = 0
  const peaks: number[] = []
  for (let lag = shortest; lag <= longest; lag++) {
    if (score[lag] > 0.3 && score[lag] >= score[lag - 1] && score[lag] > score[lag + 1]) {
      peaks.push(lag)
      best = Math.max(best, score[lag])
    }
  }
  const lag = peaks.find((candidate) => score[candidate] >= best * 0.88)
  if (lag === undefined) return { pitch: 0, clarity: 0 }
  const [a, b, c] = [score[lag - 1], score[lag], score[lag + 1]]
  const shift = (a - c) / (2 * (a - 2 * b + c) || 1)
  return { pitch: sampleRate / (lag + shift), clarity: b }
}

function track(x: Float32Array, sampleRate: number): Frame[] {
  const size = Math.round(WINDOW * sampleRate)
  const hop = Math.round(HOP * sampleRate)
  const frames: Frame[] = []
  for (let from = 0; from + size <= x.length; from += hop) {
    let sum = 0
    for (let i = from; i < from + size; i++) sum += x[i] * x[i]
    const level = 10 * Math.log10(sum / size + 1e-12)
    const time = (from + size / 2) / sampleRate
    frames.push({ time, level, ...pitchAt(x, from, size, sampleRate) })
  }
  return frames
}

/** Trims the edges where a louder voice bleeds in, and grows into silence where there is room. */
function toSpan(frames: Frame[], first: number, last: number, floor: number): Span | undefined {
  const run = frames.slice(first, last + 1)
  const length = run[run.length - 1].time - run[0].time
  const pitch = median(run.map((frame) => frame.pitch || CORE_PITCH))
  if (length < 0.14 || length > 2.6 || pitch < CORE_PITCH) return undefined

  const level = median(run.map((frame) => frame.level))
  const quiet = (frame: Frame | undefined) => !frame || frame.level < level - 7
  let from = first
  let to = last
  for (let i = 0; i < 4 && frames[from - 1] && frames[from - 1].level <= level; i++) from--
  for (let i = 0; i < 10 && frames[to + 1] && frames[to + 1].level <= frames[to].level + 1; i++)
    to++

  const around = [-9, -7, -5, -3].map((offset) => quiet(frames[from + offset]))
  around.push(...[3, 5, 7, 9].map((offset) => quiet(frames[to + offset])))
  return {
    start: Math.max(0, frames[from].time - HOP),
    end: frames[to].time,
    pitch,
    snr: level - floor,
    alone: around.filter(Boolean).length / around.length,
  }
}

/** Stretches that ring like a meow: a steady, clearly pitched voice above talking height. */
export function voicedSpans(samples: Float32Array, sampleRate: number): Span[] {
  const filtered = highPass(highPass(samples, sampleRate, 340), sampleRate, 340)
  const frames = track(filtered, sampleRate)
  if (!frames.length) return []
  const floor = percentile(
    frames.map((frame) => frame.level),
    0.05,
  )
  const spans: Span[] = []
  let first = -1
  let last = -1
  let loudest = -Infinity
  let slips = 0
  /** The last frame that needed no correcting. */
  let steady = -1
  const close = () => {
    const span = first >= 0 ? toSpan(frames, first, last, floor) : undefined
    if (span) spans.push(span)
    first = -1
    slips = 0
  }

  frames.forEach((frame, i) => {
    if (first >= 0 && i - first > 10 && frame.level > loudest + 4) {
      // Halfway through a meow, a sudden louder sound is someone else joining in.
      close()
      return
    }
    if (first >= 0) {
      loudest = Math.max(loudest, frame.level)
      // A few frames read one octave off are still the same voice. Many are another one.
      const octaves = Math.log2(frame.pitch / frames[last].pitch)
      slips = Math.abs(Math.abs(octaves) - 1) < 0.12 ? slips + 1 : 0
      if (slips > LONGEST_SLIP) {
        last = steady
        close()
        return
      }
      if (slips) frame.pitch /= 2 ** Math.round(octaves)
    }
    const ringing =
      frame.clarity >= 0.6 &&
      frame.level >= floor + 8 &&
      frame.pitch >= EDGE_PITCH &&
      frame.pitch <= HIGHEST_PITCH
    if (first >= 0) {
      const waited = frame.time - frames[last].time
      const jump = ringing ? Math.abs(Math.log2(frame.pitch / frames[last].pitch)) : 0
      if (waited > LONGEST_GAP || jump > 0.3) close()
    }
    if (!ringing) return
    if (first < 0) {
      first = i
      loudest = frame.level
    }
    last = i
    if (!slips) steady = i
  })
  close()
  return spans
}
