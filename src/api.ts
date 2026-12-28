import type { Pet, Photo, VoiceClip } from '../shared/pet.ts'
import type { Heard } from './voice/worker.ts'

/** The cat that lives here until the owner's own moves in. */
const STRANGER: Pet = {
  name: '小猫',
  coat: {
    fur: '#e9b27a',
    patch: '#c98445',
    eyes: '#7fa05a',
    nose: '#c9706a',
    marks: ['hip', 'tail'],
  },
  habits: [],
  voice: [],
}

async function ask<T>(path: string, init?: RequestInit): Promise<T> {
  const response = await fetch(path, init)
  const body = await response.json().catch(() => undefined)
  if (!response.ok) throw new Error(body?.error ?? `${path}: ${response.status}`)
  return body as T
}

const complete = (pet: Partial<Pet>): Pet => ({ ...STRANGER, ...pet })

export const loadPet = async () => complete(await ask<Partial<Pet>>('/api/pet'))

export const savePet = async (change: Partial<Pet>) =>
  complete(
    await ask<Partial<Pet>>('/api/pet', {
      method: 'PATCH',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify(change),
    }),
  )

export async function saveClip(from: string, meow: Heard, on: boolean) {
  const { start, seconds, sure, wav } = meow
  const query = new URLSearchParams({
    from,
    start: start.toFixed(3),
    seconds: seconds.toFixed(3),
    sure: sure.toFixed(3),
    on: String(on),
  })
  return complete(await ask<Partial<Pet>>(`/api/voice?${query}`, { method: 'POST', body: wav }))
}

export const changeClip = async (clip: VoiceClip, change: Pick<VoiceClip, 'on'>) =>
  complete(
    await ask<Partial<Pet>>(`/api/voice/${encodeURIComponent(clip.id)}`, {
      method: 'PATCH',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify(change),
    }),
  )

export const removeClip = async (clip: VoiceClip) =>
  complete(
    await ask<Partial<Pet>>(`/api/voice/${encodeURIComponent(clip.id)}`, { method: 'DELETE' }),
  )

export const listVideos = () => ask<{ name: string; size: number }[]>('/api/videos')

export async function readVideo(name: string) {
  const response = await fetch(`/api/videos/${encodeURIComponent(name)}`)
  if (!response.ok) throw new Error(`${name}: ${response.status}`)
  return response.arrayBuffer()
}

export const listPhotos = () => ask<Photo[]>('/api/photos')

export const photoUrl = ({ name }: Photo) => `/api/photos/${encodeURIComponent(name)}`
