export type DayPart = 'morning' | 'afternoon' | 'evening' | 'night'

export type Spot = 'desk' | 'bed' | 'window' | 'sun' | 'rug' | 'scratcher' | 'bowl' | 'near'

export type Pose =
  'sit' | 'back' | 'loaf' | 'curl' | 'sprawl' | 'bellyup' | 'groom' | 'eat' | 'play' | 'walk'

export interface Habit {
  id: string
  /** One plain sentence the owner can agree or disagree with. */
  text: string
  /** The same thing, said while it is happening in the room. */
  now: string
  /** What it was read from, so the owner can judge it. */
  proof: string
  parts: DayPart[]
  spots: Spot[]
  pose: Pose
  /** On how many different days it showed up. More days, more often in the room. */
  days: number
  /** The owner's own word beats whatever the photos said. */
  verdict?: 'yes' | 'no'
}

export interface VoiceClip {
  id: string
  /** Path inside the pet's folder. */
  file: string
  /** The video it was cut from, and where in it. */
  from: string
  start: number
  seconds: number
  /** How sure the model is that this is a cat, 0 to 1. */
  sure: number
  /** What was going on, if someone wrote it down. */
  note?: string
  /** Whether the pet in the room uses it. */
  on: boolean
}

/** Patches of the second colour. Left and right are the pet's own. */
export type Mark = 'cap' | 'right-eye' | 'left-eye' | 'lip' | 'back' | 'hip' | 'tail'

export interface Coat {
  fur: string
  patch: string
  eyes: string
  nose: string
  marks: Mark[]
}

/** One of the owner's own photos, as it can hang on the wall. */
export interface Photo {
  /** File name inside the album folder. */
  name: string
  /** By the clock of the place it was taken in, like 2025-10-07T15:08:28. */
  taken?: string
  /** Where the pet is in it: left, top, right and bottom, as shares of the photo. */
  focus?: [number, number, number, number]
  /** False keeps it off the wall. */
  hang?: boolean
}

/** What the habits were read from. */
export interface Album {
  photos: number
  videos: number
  from: string
  to: string
}

export interface Pet {
  name: string
  coat: Coat
  habits: Habit[]
  voice: VoiceClip[]
  /** What is known about some of the photos in the album. The others can hang as well. */
  photos?: Photo[]
  album?: Album
}

export const PARTS: { part: DayPart; from: number; label: string }[] = [
  { part: 'night', from: 0, label: '深夜' },
  { part: 'morning', from: 6, label: '上午' },
  { part: 'afternoon', from: 12, label: '下午' },
  { part: 'evening', from: 18, label: '晚上' },
]

export const partOfDay = (hour: number): DayPart =>
  PARTS.findLast(({ from }) => hour >= from)?.part ?? 'night'
