import { fft } from './fft.ts'
import { highPass, type Span } from './pitch.ts'

const SIZE = 2048
const HOP = SIZE / 4
const QUIETEST_GAIN = 0.06
const TARGET_LEVEL = 0.13
const LOUDEST_PEAK = 0.8
// Turning a faint recording up further than this mostly turns up the room.
const MOST_GAIN = 40

const hann = Float32Array.from(
  { length: SIZE },
  (_, i) => 0.5 - 0.5 * Math.cos((2 * Math.PI * i) / SIZE),
)

function spectrum(samples: Float32Array, from: number) {
  const re = new Float32Array(SIZE)
  const im = new Float32Array(SIZE)
  for (let i = 0; i < SIZE; i++) re[i] = (samples[from + i] ?? 0) * hann[i]
  fft(re, im)
  return { re, im }
}

/** What the room sounds like when nobody makes a sound: per frequency, the quieter moments. */
function roomTone(samples: Float32Array): Float32Array {
  const frames: Float32Array[] = []
  const step = Math.max(SIZE, Math.floor(samples.length / 240))
  for (let from = 0; from + SIZE <= samples.length; from += step) {
    const { re, im } = spectrum(samples, from)
    frames.push(Float32Array.from({ length: SIZE / 2 + 1 }, (_, k) => Math.hypot(re[k], im[k])))
  }
  const tone = new Float32Array(SIZE / 2 + 1)
  const column = new Float32Array(frames.length)
  for (let k = 0; k < tone.length; k++) {
    frames.forEach((frame, i) => (column[i] = frame[k]))
    column.sort()
    tone[k] = column[Math.floor(column.length * 0.2)] ?? 0
  }
  return tone
}

/** Turns down each frequency by how much of it is just the room. */
function quieten(samples: Float32Array, tone: Float32Array): Float32Array {
  const out = new Float32Array(samples.length + SIZE)
  const weight = new Float32Array(samples.length + SIZE)
  const previous = new Float32Array(SIZE / 2 + 1).fill(QUIETEST_GAIN)
  for (let from = -SIZE + HOP; from < samples.length; from += HOP) {
    const { re, im } = spectrum(samples, from)
    for (let k = 0; k <= SIZE / 2; k++) {
      const loud = Math.hypot(re[k], im[k])
      const over = loud > 0 ? 1 - Math.min(1, (2.2 * tone[k]) / loud) ** 2 : 0
      const wanted = Math.max(QUIETEST_GAIN, over)
      // Opens fast and closes slowly, so the tail of a meow is not chopped into chirps.
      const gain = wanted > previous[k] ? wanted : previous[k] * 0.6 + wanted * 0.4
      previous[k] = gain
      re[k] *= gain
      im[k] *= gain
      if (k > 0 && k < SIZE / 2) {
        re[SIZE - k] = re[k]
        im[SIZE - k] = -im[k]
      }
    }
    fft(re, im, true)
    for (let i = 0; i < SIZE; i++) {
      if (from + i < 0 || from + i >= out.length) continue
      out[from + i] += re[i] * hann[i]
      weight[from + i] += hann[i] * hann[i]
    }
  }
  for (let i = 0; i < samples.length; i++) out[i] /= weight[i] || 1
  return out.subarray(0, samples.length)
}

function fade(samples: Float32Array, start: number, end: number) {
  for (let i = 0; i < Math.min(start, samples.length); i++) {
    samples[i] *= Math.sin((Math.PI / 2) * (i / start)) ** 2
  }
  for (let i = 0; i < Math.min(end, samples.length); i++) {
    samples[samples.length - 1 - i] *= Math.sin((Math.PI / 2) * (i / end)) ** 2
  }
}

function level(samples: Float32Array) {
  let peak = 0
  for (const value of samples) peak = Math.max(peak, Math.abs(value))
  let sum = 0
  let count = 0
  for (const value of samples) {
    if (Math.abs(value) < peak * 0.05) continue
    sum += value * value
    count++
  }
  const loudness = Math.sqrt(sum / Math.max(1, count))
  const gain = Math.min(MOST_GAIN, TARGET_LEVEL / (loudness || 1), LOUDEST_PEAK / (peak || 1))
  for (let i = 0; i < samples.length; i++) samples[i] *= gain
}

/** One meow, lifted out of a recording: room noise down, edges soft, at an even loudness. */
export function cut(recording: Float32Array, sampleRate: number, span: Span): Float32Array {
  const from = Math.max(0, Math.round(span.start * sampleRate))
  const to = Math.min(recording.length, Math.round(span.end * sampleRate))
  const nearby = recording.subarray(
    Math.max(0, from - 4 * sampleRate),
    Math.min(recording.length, to + 4 * sampleRate),
  )
  const clip = highPass(
    quieten(recording.slice(from, to), roomTone(nearby)),
    sampleRate,
    Math.max(150, span.pitch * 0.45),
  )
  fade(clip, 0.012 * sampleRate, (span.alone > 0.7 ? 0.07 : 0.04) * sampleRate)
  level(clip)
  return clip
}

/** Keeps every third sample after removing what would fold back: 48 kHz to 16 kHz. */
export function toThird(samples: Float32Array): Float32Array {
  const reach = 24
  const taps = Float32Array.from({ length: reach * 2 + 1 }, (_, i) => {
    const t = i - reach
    const sinc = t === 0 ? 1 / 3 : Math.sin((Math.PI * t) / 3) / (Math.PI * t)
    return sinc * (0.54 + 0.46 * Math.cos((Math.PI * t) / reach))
  })
  const out = new Float32Array(Math.floor(samples.length / 3))
  for (let i = 0; i < out.length; i++) {
    let sum = 0
    for (let t = -reach; t <= reach; t++) sum += (samples[i * 3 + t] ?? 0) * taps[t + reach]
    out[i] = sum
  }
  return out
}

export function toWav(samples: Float32Array, sampleRate: number): ArrayBuffer {
  const view = new DataView(new ArrayBuffer(44 + samples.length * 2))
  const text = (offset: number, value: string) =>
    [...value].forEach((char, i) => view.setUint8(offset + i, char.charCodeAt(0)))
  text(0, 'RIFF')
  view.setUint32(4, 36 + samples.length * 2, true)
  text(8, 'WAVEfmt ')
  view.setUint32(16, 16, true)
  view.setUint16(20, 1, true)
  view.setUint16(22, 1, true)
  view.setUint32(24, sampleRate, true)
  view.setUint32(28, sampleRate * 2, true)
  view.setUint16(32, 2, true)
  view.setUint16(34, 16, true)
  text(36, 'data')
  view.setUint32(40, samples.length * 2, true)
  samples.forEach((value, i) =>
    view.setInt16(44 + i * 2, Math.round(Math.max(-1, Math.min(1, value)) * 32767), true),
  )
  return view.buffer
}
