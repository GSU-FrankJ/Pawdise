import { execFile } from 'node:child_process'
import { createHash } from 'node:crypto'
import { mkdir, open, readdir, rename, stat } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { promisify } from 'node:util'
import type { Photo } from '../shared/pet.ts'

const PLAIN = /\.(jpe?g|png|webp)$/i
/** What iPhones save. Browsers cannot open it, but macOS comes with something that can. */
const APPLE = /\.hei[cf]$/i
const CONVERTS = process.platform === 'darwin'

const run = promisify(execFile)

export const isPhoto = (name: string) =>
  !name.startsWith('.') && (PLAIN.test(name) || (CONVERTS && APPLE.test(name)))

/** Photos directly inside the owner's folder. Where they were taken is never read. */
export async function listPhotos(folder: string): Promise<Photo[]> {
  const names = (await readdir(folder)).filter(isPhoto).sort()
  const photos: Photo[] = []
  // A few at a time: a big album has more photos than the system lets us open at once.
  for (let i = 0; i < names.length; i += 64) {
    const some = names.slice(i, i + 64).map((name) => readPhoto(folder, name))
    photos.push(...(await Promise.all(some)).filter((photo) => photo !== undefined))
  }
  return photos
}

/** Nothing when the file cannot be opened, because then it cannot hang on a wall either. */
async function readPhoto(folder: string, name: string): Promise<Photo | undefined> {
  try {
    const taken = takenAt(await readStart(join(folder, name)))
    return taken ? { name, taken } : { name }
  } catch {
    return undefined
  }
}

async function readStart(path: string): Promise<Buffer> {
  const file = await open(path)
  try {
    const { buffer, bytesRead } = await file.read(Buffer.alloc(65536), 0, 65536, 0)
    return buffer.subarray(0, bytesRead)
  } finally {
    await file.close()
  }
}

const EXIF_POINTER = 0x8769
const DATE_TAKEN = 0x9003

/** When a photo was taken, by the clock of the place it was taken in. */
export function takenAt(start: Buffer): string | undefined {
  for (let at = start.indexOf('Exif\0\0'); at >= 0; at = start.indexOf('Exif\0\0', at + 1)) {
    const block = start.subarray(at + 6)
    const order = block.toString('latin1', 0, 2)
    if (order !== 'MM' && order !== 'II') continue
    const read = (offset: number, size: 2 | 4) =>
      order === 'II' ? block.readUIntLE(offset, size) : block.readUIntBE(offset, size)
    const find = (table: number, tag: number) => {
      const count = read(table, 2)
      for (let entry = table + 2; entry < table + 2 + count * 12; entry += 12) {
        if (read(entry, 2) === tag) return read(entry + 8, 4)
      }
      return undefined
    }
    try {
      const details = find(read(4, 4), EXIF_POINTER)
      const date = details === undefined ? undefined : find(details, DATE_TAKEN)
      if (date === undefined) continue
      const text = /^(\d{4}):(\d\d):(\d\d) (\d\d:\d\d:\d\d)/.exec(
        block.toString('latin1', date, date + 19),
      )
      if (text && text[1] !== '0000') return `${text[1]}-${text[2]}-${text[3]}T${text[4]}`
    } catch {
      // The block points past what was read. The photo simply has no date then.
    }
  }
  return undefined
}

const copies = new Map<string, Promise<string>>()

/** A file the browser can show: the photo itself, or a JPEG of it among the temporary files. */
export async function showable(path: string): Promise<string> {
  if (!APPLE.test(path)) return path
  const { mtimeMs } = await stat(path)
  const name = createHash('sha256').update(`${path} ${mtimeMs}`).digest('hex').slice(0, 32)
  const copy = join(tmpdir(), 'pawdise', `${name}.jpg`)
  const ready = copies.get(copy) ?? convert(path, copy)
  copies.set(copy, ready)
  ready.catch(() => copies.delete(copy))
  return ready
}

async function convert(path: string, copy: string): Promise<string> {
  if (await stat(copy).catch(() => undefined)) return copy
  await mkdir(join(tmpdir(), 'pawdise'), { recursive: true, mode: 0o700 })
  const draft = `${copy}.${process.pid}.tmp`
  const options = ['-s', 'format', 'jpeg', '-s', 'formatOptions', '85', '-Z', '1800']
  await run('sips', [...options, path, '--out', draft])
  await rename(draft, copy)
  return copy
}
