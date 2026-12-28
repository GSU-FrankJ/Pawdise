import type { VoiceClip } from '../../shared/pet.ts'

const FRAMES_PER_SECOND = 50

interface Loaded {
  id: string
  sound: AudioBuffer
  /** Loudness over time, 0 to 1. The mouth follows it. */
  loudness: number[]
}

/** Rises, holds and closes. For a pet whose voice has not been found yet. */
const SILENT_MEOW = Array.from({ length: 32 }, (_, i) => Math.sin((Math.PI * i) / 31) ** 0.7)

export function loudnessOf(samples: Float32Array, sampleRate: number): number[] {
  const size = Math.round(sampleRate / FRAMES_PER_SECOND)
  const levels = Array.from({ length: Math.ceil(samples.length / size) }, (_, i) => {
    const part = samples.subarray(i * size, (i + 1) * size)
    return Math.sqrt(part.reduce((sum, value) => sum + value * value, 0) / part.length)
  })
  const loudest = Math.max(...levels, 1e-6)
  return levels.map((level) => level / loudest)
}

/** Plays the pet's own recordings, and tells how far its mouth is open meanwhile. */
export class Player {
  muted = false
  private context?: AudioContext
  private loaded: Loaded[] = []
  private last = ''
  private speaking?: { from: number; loudness: number[] }
  private source?: AudioBufferSourceNode

  /** Browsers only allow sound after the first click, so this is called from one. */
  unlock() {
    this.context ??= new AudioContext()
  }

  async load(clips: readonly VoiceClip[]) {
    const known = new Map(this.loaded.map((clip) => [clip.id, clip]))
    const context = new OfflineAudioContext(1, 1, 48000)
    const loaded = await Promise.all(
      clips.map(async ({ id, file }) => {
        const existing = known.get(id)
        if (existing) return existing
        const response = await fetch(`/pet/${file}`)
        if (!response.ok) return undefined
        const sound = await context.decodeAudioData(await response.arrayBuffer())
        return { id, sound, loudness: loudnessOf(sound.getChannelData(0), sound.sampleRate) }
      }),
    )
    this.loaded = loaded.filter((clip) => clip !== undefined)
  }

  loudness(id: string) {
    return this.loaded.find((clip) => clip.id === id)?.loudness
  }

  get busy() {
    return this.speaking !== undefined && this.position() < this.speaking.loudness.length
  }

  /** One of the given clips, never the same twice in a row when there is a choice. */
  meow(ids: readonly string[]) {
    const ready = this.loaded.filter((clip) => ids.includes(clip.id))
    const fresh = ready.filter((clip) => clip.id !== this.last)
    const options = fresh.length ? fresh : ready
    void this.play(options[Math.floor(Math.random() * options.length)])
  }

  replay(id: string) {
    void this.play(this.loaded.find((clip) => clip.id === id))
  }

  /** How open the mouth is right now, 0 to 1. */
  mouth(): number {
    if (!this.busy || !this.speaking) return 0
    return this.speaking.loudness[Math.floor(this.position())] ?? 0
  }

  private async play(clip: Loaded | undefined) {
    this.source?.stop()
    this.source = undefined
    if (clip && this.context && !this.muted) {
      this.last = clip.id
      await this.context.resume()
      this.source = this.context.createBufferSource()
      this.source.buffer = clip.sound
      this.source.connect(this.context.destination)
      this.source.start()
    }
    this.speaking = { from: performance.now(), loudness: clip?.loudness ?? SILENT_MEOW }
  }

  private position() {
    return ((performance.now() - (this.speaking?.from ?? 0)) / 1000) * FRAMES_PER_SECOND
  }
}
