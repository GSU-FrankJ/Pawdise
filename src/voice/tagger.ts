import * as ort from 'onnxruntime-web/wasm'
import { TAGGER_RATE } from './find.ts'

// AudioSet labels used by the CED model.
const CAT = [81, 83, 85]
const PEOPLE = [0, 1, 2, 3, 4, 13, 15, 16, 17, 20, 27, 71]

export interface Tags {
  cat: number
  people: number
}

export interface Tagger {
  tag(clip: Float32Array): Promise<Tags>
}

export async function createTagger(model: Uint8Array): Promise<Tagger> {
  const session = await ort.InferenceSession.create(model, { executionProviders: ['wasm'] })
  return {
    async tag(clip) {
      const heard = onOneSecond(clip)
      const waveform = new ort.Tensor('float32', heard, [1, heard.length])
      const { logits } = await session.run({ waveform })
      const scores = logits.data as Float32Array
      const top = (labels: number[]) => Math.max(...labels.map((label) => scores[label]))
      return { cat: top(CAT), people: top(PEOPLE) }
    },
  }
}

/** The model wants at least a second, so short clips sit in the middle of silence. */
function onOneSecond(clip: Float32Array) {
  if (clip.length >= TAGGER_RATE) return clip
  const padded = new Float32Array(TAGGER_RATE)
  padded.set(clip, Math.floor((TAGGER_RATE - clip.length) / 2))
  return padded
}
