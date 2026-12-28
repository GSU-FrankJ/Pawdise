import { cut, toThird } from './cut.ts'
import { voicedSpans } from './pitch.ts'
import type { Tagger } from './tagger.ts'

export const TAGGER_RATE = 16000
export const RECORDING_RATE = TAGGER_RATE * 3

/** Sure enough to use without asking. */
export const SURE = 0.6
/** People imitate their cats while filming. Those land between this and SURE, so the owner decides. */
const MAYBE = 0.2

export interface FoundMeow {
  start: number
  seconds: number
  sure: number
  samples: Float32Array
}

/**
 * Looks for meows in one recording. Pitch narrows a long video down to a few short stretches,
 * then the model listens to each stretch alone, so someone talking right after cannot confuse it.
 */
export async function findMeows(recording: Float32Array, tagger: Tagger): Promise<FoundMeow[]> {
  const small = toThird(recording)
  const found: FoundMeow[] = []
  for (const span of voicedSpans(small, TAGGER_RATE)) {
    const { cat, people } = await tagger.tag(
      small.slice(Math.round(span.start * TAGGER_RATE), Math.round(span.end * TAGGER_RATE)),
    )
    if (cat < MAYBE || people > cat) continue
    const samples = cut(recording, RECORDING_RATE, span)
    found.push({
      start: span.start,
      seconds: samples.length / RECORDING_RATE,
      sure: cat,
      samples,
    })
  }
  return found
}
