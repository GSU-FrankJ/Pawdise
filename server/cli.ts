#!/usr/bin/env node
import { spawn } from 'node:child_process'
import { stat } from 'node:fs/promises'
import { createServer } from 'node:http'
import { resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { parseArgs } from 'node:util'
import { createApp } from './app.ts'
import { openPet, petsHome } from './pets.ts'

const HELP = `Pawdise, a little pixel home for your pet.

  pawdise [folder]        open the room, with your photos and videos in [folder]

  --pet <name>            which pet to open (default: the one you have)
  --port <number>         default 4170
  --no-open               do not open the browser

Pets live in ${petsHome()} as plain folders. Nothing leaves this computer.
`

const say = (text: string) => process.stdout.write(text + '\n')

function openBrowser(url: string) {
  const [command, ...args] =
    process.platform === 'darwin'
      ? ['open', url]
      : process.platform === 'win32'
        ? ['cmd', '/c', 'start', '', url]
        : ['xdg-open', url]
  // No browser to open is fine: the address is printed anyway.
  spawn(command, args, { stdio: 'ignore', detached: true })
    .on('error', () => undefined)
    .unref()
}

async function main() {
  const { values, positionals } = parseArgs({
    allowPositionals: true,
    allowNegative: true,
    options: {
      pet: { type: 'string' },
      port: { type: 'string', default: '4170' },
      open: { type: 'boolean', default: true },
      help: { type: 'boolean', short: 'h', default: false },
    },
  })
  if (values.help) return say(HELP)

  const port = Number(values.port)
  if (!Number.isInteger(port) || port < 0 || port > 65535) {
    throw new Error(`"${values.port}" is not a port number.`)
  }
  const album = positionals[0] ? resolve(positionals[0]) : undefined
  if (album && !(await stat(album).catch(() => undefined))?.isDirectory()) {
    throw new Error(`There is no folder at ${album}.`)
  }

  const web = fileURLToPath(new URL('../web', import.meta.url))
  const pet = await openPet(petsHome(), values.pet)
  const server = createServer(createApp(web, { pet, album }))
  server.on('error', (error: NodeJS.ErrnoException) => {
    const busy = error.code === 'EADDRINUSE'
    process.stderr.write(
      busy ? `Port ${port} is taken. Try --port ${port + 1}.\n` : `${error.message}\n`,
    )
    process.exit(1)
  })
  // Loopback only: nobody else on the network can open it.
  server.listen(port, '127.0.0.1', () => {
    const address = server.address()
    const url = `http://localhost:${typeof address === 'object' ? address?.port : port}`
    say(`Pawdise is at ${url}  (Ctrl+C to close)`)
    if (values.open) openBrowser(url)
  })
}

main().catch((error: Error) => {
  process.stderr.write(`${error.message}\n`)
  process.exit(1)
})
