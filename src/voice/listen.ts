import { RECORDING_RATE } from './find.ts'
import type { Answer, Heard } from './worker.ts'

export interface Source {
  name: string
  read(): Promise<ArrayBuffer>
}

export interface Progress {
  done: number
  total: number
  /** Videos without sound, or ones that could not be opened. */
  skipped: number
}

/** The browser opens the video's sound itself, so nothing else has to be installed. */
async function soundOf(video: ArrayBuffer): Promise<Float32Array | undefined> {
  const context = new OfflineAudioContext(1, 1, RECORDING_RATE)
  const audio = await context.decodeAudioData(video).catch(() => undefined)
  if (!audio) return undefined
  const mono = new Float32Array(audio.length)
  for (let channel = 0; channel < audio.numberOfChannels; channel++) {
    audio.getChannelData(channel).forEach((value, i) => (mono[i] += value))
  }
  return mono.map((value) => value / audio.numberOfChannels)
}

/** Goes through the videos one at a time, so even a big folder never fills the memory. */
export async function listen(
  sources: readonly Source[],
  onFound: (source: Source, meow: Heard) => Promise<void>,
  onProgress: (progress: Progress) => void,
  signal: AbortSignal,
) {
  const worker = new Worker(new URL('./worker.ts', import.meta.url), { type: 'module' })
  const ask = (recording: Float32Array) =>
    new Promise<Heard[] | undefined>((resolve, reject) => {
      worker.onmessage = ({ data }: MessageEvent<Answer>) => {
        if ('found' in data) resolve(data.found)
        else if (data.fatal) reject(new Error(data.error))
        else resolve(undefined)
      }
      worker.onerror = (event) => reject(new Error(event.message || 'The listener stopped.'))
      worker.postMessage(recording, [recording.buffer])
    })

  const progress: Progress = { done: 0, total: sources.length, skipped: 0 }
  try {
    onProgress({ ...progress })
    for (const source of sources) {
      if (signal.aborted) return
      const sound = await soundOf(await source.read())
      const meows = sound && (await ask(sound))
      if (!meows) progress.skipped++
      for (const meow of meows ?? []) await onFound(source, meow)
      progress.done++
      onProgress({ ...progress })
    }
  } finally {
    worker.terminate()
  }
}
