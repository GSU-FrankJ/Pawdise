import { createReadStream } from 'node:fs'
import { readdir, stat } from 'node:fs/promises'
import type { IncomingMessage, ServerResponse } from 'node:http'
import { basename, extname, join, resolve, sep } from 'node:path'
import { pipeline } from 'node:stream/promises'

const TYPES: Record<string, string> = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.webp': 'image/webp',
  '.wasm': 'application/wasm',
  '.onnx': 'application/octet-stream',
  '.wav': 'audio/wav',
  '.mov': 'video/quicktime',
  '.mp4': 'video/mp4',
  '.m4v': 'video/mp4',
  '.webm': 'video/webm',
}

const VIDEO = /\.(mov|mp4|m4v|webm)$/i

export interface MediaFile {
  name: string
  size: number
}

/** Videos directly inside the folder the owner pointed us to. Nothing deeper, nothing else. */
export async function listVideos(folder: string): Promise<MediaFile[]> {
  const names = (await readdir(folder)).filter((name) => VIDEO.test(name) && !name.startsWith('.'))
  const files = await Promise.all(
    names.map(async (name) => {
      const info = await stat(join(folder, name)).catch(() => undefined)
      return info?.isFile() ? { name, size: info.size } : undefined
    }),
  )
  return files.filter((file) => file !== undefined).sort((a, b) => a.name.localeCompare(b.name))
}

/** Resolves a requested path, or nothing when it would leave the folder. */
export function inside(folder: string, requested: string): string | undefined {
  const root = resolve(folder)
  const path = resolve(root, '.' + sep + requested)
  return path === root || path.startsWith(root + sep) ? path : undefined
}

export async function sendFile(
  request: IncomingMessage,
  response: ServerResponse,
  path: string | undefined,
  cache = 'no-cache',
): Promise<boolean> {
  const info = path ? await stat(path).catch(() => undefined) : undefined
  if (!path || !info?.isFile() || basename(path).startsWith('.')) return false

  response.setHeader(
    'content-type',
    TYPES[extname(path).toLowerCase()] ?? 'application/octet-stream',
  )
  response.setHeader('cache-control', cache)
  response.setHeader('accept-ranges', 'bytes')
  const range = /^bytes=(\d+)-(\d*)$/.exec(request.headers.range ?? '')
  const start = range ? Number(range[1]) : 0
  const end = range?.[2] ? Math.min(Number(range[2]), info.size - 1) : info.size - 1
  if (range && start > end) {
    response.writeHead(416, { 'content-range': `bytes */${info.size}` }).end()
    return true
  }
  response.setHeader('content-length', info.size === 0 ? 0 : end - start + 1)
  if (range) response.setHeader('content-range', `bytes ${start}-${end}/${info.size}`)
  response.writeHead(range ? 206 : 200)
  if (request.method === 'HEAD' || info.size === 0) {
    response.end()
    return true
  }
  // A closed tab ends the stream early, which is not worth reporting.
  await pipeline(createReadStream(path, { start, end }), response).catch(() => undefined)
  return true
}
