import type { IncomingMessage, RequestListener, ServerResponse } from 'node:http'
import { type ApiOptions, createApi } from './api.ts'
import { inside, sendFile } from './files.ts'

/** The pet's own things first, then the page itself out of the `web` folder. */
export function createApp(web: string, options: ApiOptions): RequestListener {
  const api = createApi(options)

  const answer = async (request: IncomingMessage, response: ServerResponse) => {
    if (await api(request, response)) return
    const path = decodeURIComponent(new URL(request.url ?? '/', 'http://localhost').pathname)
    const cache = path.startsWith('/assets/') ? 'public, max-age=31536000, immutable' : 'no-cache'
    const file = inside(web, path === '/' ? 'index.html' : path)
    if (await sendFile(request, response, file, cache)) return
    response.writeHead(404).end('Not found.')
  }

  return (request, response) => {
    answer(request, response).catch(() => {
      // An address that makes no sense is no reason to close the room.
      if (response.headersSent) response.destroy()
      else response.writeHead(400).end('Bad request.')
    })
  }
}
