import assert from 'node:assert/strict'
import { test } from 'node:test'
import { toWav } from '../src/voice/cut.ts'
import { RECORDING_RATE, TAGGER_RATE, findMeows } from '../src/voice/find.ts'
import { voicedSpans } from '../src/voice/pitch.ts'
import type { Tagger } from '../src/voice/tagger.ts'

/** A voice with overtones on top of a quiet room. `pitch` goes from 0 to 1 through the sound. */
function sing(
  into: Float32Array,
  rate: number,
  start: number,
  end: number,
  pitch: (at: number) => number,
) {
  let phase = 0
  for (let i = Math.round(start * rate); i < end * rate; i++) {
    const at = (i / rate - start) / (end - start)
    phase += (2 * Math.PI * pitch(at)) / rate
    const loud = 0.3 * Math.sin(Math.PI * Math.min(1, Math.max(0, at))) ** 0.5
    for (let k = 1; k <= 6; k++) into[i] += (loud * Math.sin(phase * k)) / k
  }
}

function room(seconds: number, rate: number) {
  let seed = 7
  return Float32Array.from({ length: seconds * rate }, () => {
    seed = (seed * 48271) % 2147483647
    return (seed / 2147483647 - 0.5) * 0.004
  })
}

const meow = (at: number) => 420 + 260 * Math.sin(Math.PI * at)
const talk = () => 130

test('a meow is found where it is, talking is left alone', () => {
  const sound = room(6, TAGGER_RATE)
  sing(sound, TAGGER_RATE, 1, 2.2, talk)
  sing(sound, TAGGER_RATE, 4, 4.7, meow)
  const spans = voicedSpans(sound, TAGGER_RATE)
  assert.equal(spans.length, 1)
  assert.ok(Math.abs(spans[0].start - 4) < 0.1, `starts at ${spans[0].start}`)
  assert.ok(Math.abs(spans[0].end - 4.7) < 0.15, `ends at ${spans[0].end}`)
  assert.ok(spans[0].pitch > 420 && spans[0].pitch < 700)
})

test('a faint sound that jumps an octave and fades does not end the search', () => {
  // Shapes taken from real videos in which this used to happen.
  for (const [first, then, burst, loud, fade] of [
    [261, 521, 0.03, 0.006, 0.04],
    [520, 260, 0.03, 0.006, 0.1],
    [880, 435, 0.05, 0.004, 0.2],
  ]) {
    const sound = room(2, TAGGER_RATE)
    let phase = 0
    for (let i = TAGGER_RATE; i < 1.4 * TAGGER_RATE; i++) {
      const after = i / TAGGER_RATE - 1 - burst
      phase += (2 * Math.PI * (after < 0 ? first : then)) / TAGGER_RATE
      const level = loud * Math.exp(-Math.max(0, after) / fade)
      for (let k = 1; k <= 3; k++) sound[i] += (level * Math.sin(phase * k)) / k
    }
    assert.doesNotThrow(() => voicedSpans(sound, TAGGER_RATE))
  }
})

test('silence and very short recordings are fine', () => {
  assert.deepEqual(voicedSpans(new Float32Array(0), TAGGER_RATE), [])
  assert.deepEqual(voicedSpans(new Float32Array(200), TAGGER_RATE), [])
  assert.deepEqual(voicedSpans(new Float32Array(TAGGER_RATE), TAGGER_RATE), [])
})

test('the model has the last word', async () => {
  const sound = room(4, RECORDING_RATE)
  sing(sound, RECORDING_RATE, 2, 2.6, meow)
  const says = (cat: number, people: number): Tagger => ({ tag: async () => ({ cat, people }) })
  const [found] = await findMeows(sound, says(0.9, 0.1))
  assert.equal(found.sure, 0.9)
  assert.ok(found.samples.every((value) => Math.abs(value) <= 1))
  assert.equal((await findMeows(sound, says(0.1, 0))).length, 0)
  assert.equal((await findMeows(sound, says(0.4, 0.7))).length, 0)
})

test('clips are saved as ordinary 16-bit WAV files', () => {
  const wav = Buffer.from(toWav(Float32Array.of(0, 1, -1, 2), 48000))
  assert.equal(wav.toString('latin1', 0, 4) + wav.toString('latin1', 8, 12), 'RIFFWAVE')
  assert.equal(wav.readUInt32LE(24), 48000)
  assert.equal(wav.length, 44 + 8)
  assert.deepEqual(
    [wav.readInt16LE(46), wav.readInt16LE(48), wav.readInt16LE(50)],
    [32767, -32767, 32767],
  )
})
