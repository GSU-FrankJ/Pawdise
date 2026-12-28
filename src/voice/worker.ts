import wasm from 'onnxruntime-web/ort-wasm-simd-threaded.wasm?url'
import { env } from 'onnxruntime-web/wasm'
import { toWav } from './cut.ts'
import { type FoundMeow, RECORDING_RATE, findMeows } from './find.ts'
import { type Tagger, createTagger } from './tagger.ts'

export interface Heard extends Omit<FoundMeow, 'samples'> {
  wav: ArrayBuffer
}

/** `fatal` means the model itself is missing, so there is no point in going on. */
export type Answer = { found: Heard[] } | { error: string; fatal: boolean }

env.wasm.wasmPaths = { wasm }
env.wasm.numThreads = 1

let tagger: Promise<Tagger> | undefined

async function loadTagger() {
  const response = await fetch('/models/ced-tiny.onnx')
  if (!response.ok) throw new Error(`models/ced-tiny.onnx: ${response.status}`)
  return createTagger(new Uint8Array(await response.arrayBuffer()))
}

self.onmessage = async ({ data }: MessageEvent<Float32Array>) => {
  let ready: Tagger
  try {
    ready = await (tagger ??= loadTagger())
  } catch (error) {
    tagger = undefined
    return answer({ error: (error as Error).message, fatal: true })
  }
  try {
    const found = (await findMeows(data, ready)).map(({ samples, ...meow }) => ({
      ...meow,
      wav: toWav(samples, RECORDING_RATE),
    }))
    answer({ found })
  } catch (error) {
    answer({ error: (error as Error).message, fatal: false })
  }
}

const answer = (value: Answer) => self.postMessage(value)
