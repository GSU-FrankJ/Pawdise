import { stat } from 'node:fs/promises'
import type { IncomingMessage, ServerResponse } from 'node:http'
import { basename } from 'node:path'
import type { Pet, Photo, VoiceClip } from '../shared/pet.ts'
import { inside, listVideos, sendFile } from './files.ts'
import type { PetFolder } from './pets.ts'
import { isPhoto, listPhotos, showable } from './photos.ts'

const LARGEST_CLIP = 4 * 1024 * 1024
const PET_FIELDS = ['name', 'habits'] as const
const CLIP_FIELDS = ['on', 'note'] as const

class BadRequest extends Error {
  readonly status: number
  constructor(message: string, status = 400) {
    super(message)
    this.status = status
  }
}

/**
 * Photos and voices are private. The server only answers pages it served itself, so another
 * website open in the same browser cannot reach in, even by pointing a domain at this machine.
 */
export function isOwnPage(request: IncomingMessage): boolean {
  const host = request.headers.host ?? ''
  if (!/^(localhost|127\.0\.0\.1|\[::1\])(:\d+)?$/.test(host)) return false
  const origin = request.headers.origin
  if (origin && origin !== `http://${host}`) return false
  const site = request.headers['sec-fetch-site']
  return site === undefined || site === 'same-origin' || site === 'none'
}

async function readBody(request: IncomingMessage, limit: number): Promise<Buffer> {
  const parts: Buffer[] = []
  let size = 0
  for await (const part of request) {
    size += (part as Buffer).length
    if (size > limit) throw new BadRequest('That is too large.', 413)
    parts.push(part as Buffer)
  }
  return Buffer.concat(parts)
}

function readClip(query: URLSearchParams): Omit<VoiceClip, 'id' | 'file'> {
  const number = (key: string) => {
    const value = Number(query.get(key))
    if (!query.get(key) || !Number.isFinite(value) || value < 0) {
      throw new BadRequest(`"${key}" should be a number.`)
    }
    return value
  }
  const from = query.get('from')
  if (!from) throw new BadRequest('"from" is missing.')
  return {
    from,
    start: number('start'),
    seconds: number('seconds'),
    sure: number('sure'),
    on: query.get('on') === 'true',
  }
}

/** Only the fields a page may change. Anything else in the request is ignored. */
async function readChange<Key extends string>(request: IncomingMessage, fields: readonly Key[]) {
  const text = (await readBody(request, 1024 * 1024)).toString('utf8')
  let body: Record<string, unknown>
  try {
    body = JSON.parse(text)
  } catch {
    throw new BadRequest('That is not valid JSON.')
  }
  if (typeof body !== 'object' || body === null) throw new BadRequest('That is not an object.')
  return Object.fromEntries(fields.filter((key) => key in body).map((key) => [key, body[key]]))
}

export interface ApiOptions {
  pet: PetFolder
  /** Folder with the owner's own photos and videos, if they pointed at one. */
  album?: string
}

const isFile = async (path: string) => (await stat(path).catch(() => undefined))?.isFile() ?? false

/** Every photo in the album with what is known about it, except the ones kept off the wall. */
async function photosFor(pet: PetFolder, album: string): Promise<Photo[]> {
  const { photos = [] } = await pet.load()
  const known = new Map(photos.map((photo) => [photo.name, photo]))
  return (await listPhotos(album))
    .map((photo) => ({ ...photo, ...known.get(photo.name) }))
    .filter(({ hang }) => hang !== false)
}

/** Handles /api and /pet. Resolves to false when the request is for something else. */
export function createApi({ pet, album }: ApiOptions) {
  const json = (response: ServerResponse, value: unknown, status = 200) => {
    response.writeHead(status, {
      'content-type': 'application/json; charset=utf-8',
      'cache-control': 'no-store',
    })
    response.end(JSON.stringify(value))
  }

  const route = async (request: IncomingMessage, response: ServerResponse, url: URL) => {
    const path = decodeURIComponent(url.pathname)
    const is = (method: string, expected: string) => request.method === method && path === expected
    const reading = request.method === 'GET' || request.method === 'HEAD'

    if (is('GET', '/api/pet')) return json(response, await pet.load())
    if (is('PATCH', '/api/pet')) {
      const change: Partial<Pet> = await readChange(request, PET_FIELDS)
      return json(response, await pet.update((current) => ({ ...current, ...change })))
    }
    if (is('POST', '/api/voice')) {
      const clip = readClip(url.searchParams)
      return json(response, await pet.addClip(clip, await readBody(request, LARGEST_CLIP)), 201)
    }
    if (request.method === 'PATCH' && path.startsWith('/api/voice/')) {
      const change: Partial<VoiceClip> = await readChange(request, CLIP_FIELDS)
      return json(response, await pet.changeClip(path.slice('/api/voice/'.length), change))
    }
    if (request.method === 'DELETE' && path.startsWith('/api/voice/')) {
      return json(response, await pet.removeClip(path.slice('/api/voice/'.length)))
    }
    if (is('GET', '/api/videos')) return json(response, album ? await listVideos(album) : [])
    if (reading && album && path.startsWith('/api/videos/')) {
      const file = inside(album, path.slice('/api/videos/'.length))
      if (await sendFile(request, response, file)) return
    }
    if (is('GET', '/api/photos')) return json(response, album ? await photosFor(pet, album) : [])
    if (reading && album && path.startsWith('/api/photos/')) {
      const file = inside(album, path.slice('/api/photos/'.length))
      if (file && isPhoto(basename(file)) && (await isFile(file))) {
        if (await sendFile(request, response, await showable(file))) return
      }
    }
    if (reading && path.startsWith('/pet/')) {
      if (await sendFile(request, response, inside(pet.path, path.slice('/pet/'.length)))) return
    }
    json(response, { error: 'Not found.' }, 404)
  }

  return async (request: IncomingMessage, response: ServerResponse): Promise<boolean> => {
    const url = new URL(request.url ?? '/', 'http://localhost')
    if (!/^\/(api|pet)\//.test(url.pathname)) return false
    if (!isOwnPage(request)) {
      json(response, { error: 'Pawdise only talks to its own page.' }, 403)
      return true
    }
    response.setHeader('cross-origin-resource-policy', 'same-origin')
    try {
      await route(request, response, url)
    } catch (error) {
      const status = error instanceof BadRequest ? error.status : 500
      if (!response.headersSent) json(response, { error: (error as Error).message }, status)
      else response.destroy()
    }
    return true
  }
}
