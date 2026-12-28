import { mkdir, readdir, readFile, rename, rm, writeFile } from 'node:fs/promises'
import { homedir } from 'node:os'
import { join } from 'node:path'
import type { Pet, VoiceClip } from '../shared/pet.ts'

export const petsHome = () => process.env.PAWDISE_HOME ?? join(homedir(), 'Pawdise')

/** Folder names stay readable, and can never climb out of the pets folder. */
export const slug = (name: string) =>
  name
    .trim()
    .toLowerCase()
    .replace(/[^\p{L}\p{N}]+/gu, '-')
    .replace(/^-+|-+$/g, '') || 'pet'

/** Every pet is one plain folder: pet.json next to the sounds cut for it. */
export class PetFolder {
  readonly path: string
  private queue: Promise<unknown> = Promise.resolve()

  constructor(path: string) {
    this.path = path
  }

  async load(): Promise<Partial<Pet>> {
    try {
      return JSON.parse(await readFile(join(this.path, 'pet.json'), 'utf8')) as Partial<Pet>
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code === 'ENOENT') return {}
      throw error
    }
  }

  update(change: (pet: Partial<Pet>) => Partial<Pet>): Promise<Partial<Pet>> {
    return this.inOrder(async () => {
      const pet = change(await this.load())
      await mkdir(this.path, { recursive: true })
      // Written beside the real file first, so a crash cannot leave half a pet behind.
      const draft = join(this.path, 'pet.json.tmp')
      await writeFile(draft, JSON.stringify(pet, null, 2) + '\n')
      await rename(draft, join(this.path, 'pet.json'))
      return pet
    })
  }

  /** Found again, a clip keeps what the owner already decided about it. */
  async addClip(clip: Omit<VoiceClip, 'id' | 'file'>, wav: Buffer) {
    const id = `${slug(clip.from.replace(/\.[^.]+$/, ''))}-${Math.round(clip.start * 1000)}`
    const file = `voice/${id}.wav`
    await mkdir(join(this.path, 'voice'), { recursive: true })
    await writeFile(join(this.path, file), wav)
    return this.update((pet) => {
      const voice = pet.voice ?? []
      const known = voice.find((other) => other.id === id)
      const added = { ...clip, id, file, ...(known && { on: known.on, note: known.note }) }
      return { ...pet, voice: [...voice.filter((other) => other !== known), added] }
    })
  }

  async changeClip(id: string, change: Partial<Pick<VoiceClip, 'on' | 'note'>>) {
    return this.update((pet) => ({
      ...pet,
      voice: (pet.voice ?? []).map((clip) => (clip.id === id ? { ...clip, ...change } : clip)),
    }))
  }

  async removeClip(id: string) {
    const clip = (await this.load()).voice?.find((other) => other.id === id)
    if (clip) await rm(join(this.path, 'voice', `${id}.wav`), { force: true })
    return this.update((pet) => ({
      ...pet,
      voice: (pet.voice ?? []).filter((other) => other.id !== id),
    }))
  }

  private inOrder<T>(work: () => Promise<T>): Promise<T> {
    const next = this.queue.then(work, work)
    this.queue = next.catch(() => undefined)
    return next
  }
}

/** Picks the named pet, or the only one there is. */
export async function openPet(home: string, name?: string): Promise<PetFolder> {
  if (name) return new PetFolder(join(home, slug(name)))
  const entries = await readdir(home, { withFileTypes: true }).catch(() => [])
  const folders = entries.filter((entry) => entry.isDirectory() && !entry.name.startsWith('.'))
  return new PetFolder(join(home, folders.map(({ name }) => name).sort()[0] ?? 'pet'))
}
