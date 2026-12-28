import assert from 'node:assert/strict'
import { mkdir, mkdtemp, readFile, readdir, rm, symlink, writeFile } from 'node:fs/promises'
import { type RequestOptions, createServer, request } from 'node:http'
import type { AddressInfo } from 'node:net'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { after, before, test } from 'node:test'
import type { Photo } from '../shared/pet.ts'
import { createApp } from '../server/app.ts'
import { PetFolder, openPet, slug } from '../server/pets.ts'
import { takenAt } from '../server/photos.ts'

let home: string
let port: number
const server = createServer()

before(async () => {
  home = await mkdtemp(join(tmpdir(), 'pawdise-test-'))
  await mkdir(join(home, 'album'))
  await mkdir(join(home, 'pets', 'mochi'), { recursive: true })
  await writeFile(join(home, 'secret.jpg'), 'secret')
  await writeFile(join(home, 'album', 'a.jpg'), 'a')
  await writeFile(join(home, 'album', 'b.png'), 'b')
  await writeFile(join(home, 'album', '.hidden.jpg'), 'hidden')
  await writeFile(join(home, 'album', 'diary.txt'), 'diary')
  await mkdir(join(home, 'web'))
  await writeFile(join(home, 'web', 'index.html'), 'the room')
  const pet = new PetFolder(join(home, 'pets', 'mochi'))
  server.on('request', createApp(join(home, 'web'), { pet, album: join(home, 'album') }))
  await new Promise<void>((done) => server.listen(0, '127.0.0.1', done))
  port = (server.address() as AddressInfo).port
})

after(async () => {
  server.close()
  await rm(home, { recursive: true })
})

/** `fetch` tidies paths and headers up, and those are exactly what is tested here. */
function ask(path: string, { body, ...options }: RequestOptions & { body?: string | Buffer } = {}) {
  return new Promise<{ status: number; text: string }>((done, fail) => {
    const asked = request({ host: '127.0.0.1', port, path, ...options }, (response) => {
      const parts: Buffer[] = []
      response.on('data', (part) => parts.push(part))
      response.on('end', () =>
        done({ status: response.statusCode ?? 0, text: Buffer.concat(parts).toString() }),
      )
    })
    asked.on('error', fail)
    asked.end(body)
  })
}
const pet = async () => JSON.parse((await ask('/api/pet')).text)

test('other websites get nothing', async () => {
  const own = `localhost:${port}`
  assert.equal((await ask('/api/pet', { headers: { host: own } })).status, 200)
  for (const headers of [
    { host: 'evil.example' },
    { host: `evil.example:${port}` },
    { host: own, origin: 'https://evil.example' },
    { host: own, origin: 'null' },
    { host: own, 'sec-fetch-site': 'cross-site' },
  ]) {
    assert.equal((await ask('/api/pet', { headers })).status, 403, JSON.stringify(headers))
    assert.equal((await ask('/api/photos/a.jpg', { headers })).status, 403)
  }
})

test('only photos inside the album can be read', async () => {
  assert.equal((await ask('/api/photos/a.jpg')).text, 'a')
  for (const path of [
    '../secret.jpg',
    '..%2Fsecret.jpg',
    '%2e%2e%2fsecret.jpg',
    '.hidden.jpg',
    'diary.txt',
    '',
  ]) {
    const { status, text } = await ask(`/api/photos/${path}`)
    assert.equal(status, 404, path)
    assert.doesNotMatch(text, /secret|diary\b.*diary|hidden/)
  }
  assert.equal((await ask('/pet/..%2f..%2fsecret.jpg')).status, 404)
  assert.equal((await ask('/api/videos/..%2fsecret.jpg')).status, 404)
})

test('an address that makes no sense does not close the room', async () => {
  for (const path of ['/%', '//', '/api/%', '/api/photos/%ff', '/%00', '/pet/%00']) {
    const { status } = await ask(path)
    assert.ok(status >= 400, `${path}: ${status}`)
  }
  assert.equal((await ask('/')).text, 'the room')
  assert.equal((await ask('/../secret.jpg')).status, 404)
  assert.equal((await ask('/..%2fsecret.jpg')).status, 404)
})

test('every photo can hang, new ones too, except those kept off the wall', async () => {
  const offered = async () => JSON.parse((await ask('/api/photos')).text)
  assert.deepEqual(await offered(), [{ name: 'a.jpg' }, { name: 'b.png' }])
  const folder = new PetFolder(join(home, 'pets', 'mochi'))
  const focus: Photo['focus'] = [0.1, 0.2, 0.3, 0.4]
  const photos = [{ name: 'a.jpg', hang: false }, { name: 'b.png', focus }, { name: 'gone.jpg' }]
  await folder.update((now) => ({ ...now, photos }))
  assert.deepEqual(await offered(), [{ name: 'b.png', focus }])
  await writeFile(join(home, 'album', 'new.jpg'), exif('MM', '2026:01:02 03:04:05'))
  // Neither of these is a photo, whatever its name says.
  await mkdir(join(home, 'album', 'folder.jpg'))
  await symlink(join(home, 'nowhere'), join(home, 'album', 'broken.jpg'))
  assert.deepEqual(await offered(), [
    { name: 'b.png', focus },
    { name: 'new.jpg', taken: '2026-01-02T03:04:05' },
  ])
})

test('a page can change the name and habits, and nothing it should not', async () => {
  const body = JSON.stringify({ name: 'Mochi', voice: [{ file: '../../secret.jpg' }], extra: 1 })
  assert.equal((await ask('/api/pet', { method: 'PATCH', body })).status, 200)
  const now = await pet()
  assert.equal(now.name, 'Mochi')
  assert.equal(now.voice, undefined)
  assert.equal(now.extra, undefined)
  assert.equal((await ask('/api/pet', { method: 'PATCH', body: '{' })).status, 400)
  assert.equal((await ask('/api/pet', { method: 'PATCH', body: 'null' })).status, 400)
})

test('changes made at the same moment all stay', async () => {
  const folder = new PetFolder(join(home, 'pets', 'busy'))
  await Promise.all(
    Array.from({ length: 20 }, (_, i) =>
      folder.addClip(
        { from: `${i}.mov`, start: 1, seconds: 1, sure: 0.9, on: true },
        Buffer.from('wav'),
      ),
    ),
  )
  assert.equal((await folder.load()).voice?.length, 20)
})

test('a clip found again keeps what was decided about it', async () => {
  const find = (on: boolean) =>
    ask(
      `/api/voice?from=${encodeURIComponent('../../IMG 1.MOV')}&start=4.75&seconds=0.8&sure=0.7&on=${on}`,
      {
        method: 'POST',
        body: 'wav',
      },
    )
  assert.equal((await find(true)).status, 201)
  const [{ id, file }] = (await pet()).voice
  assert.equal(file, 'voice/img-1-4750.wav')
  await ask(`/api/voice/${id}`, { method: 'PATCH', body: JSON.stringify({ on: false, file: 'x' }) })
  await find(true)
  const { voice } = await pet()
  assert.equal(voice.length, 1)
  assert.deepEqual([voice[0].on, voice[0].file], [false, file])
  await ask(`/api/voice/${id}`, { method: 'DELETE' })
  assert.deepEqual((await pet()).voice, [])
  assert.deepEqual(await readdir(join(home, 'pets', 'mochi', 'voice')), [])
  assert.equal(await readFile(join(home, 'secret.jpg'), 'utf8'), 'secret')
})

test('without a name the first pet opens, and names never leave the pets folder', async () => {
  await mkdir(join(home, 'many', 'zoe'), { recursive: true })
  await mkdir(join(home, 'many', 'ada'), { recursive: true })
  assert.equal((await openPet(join(home, 'many'))).path, join(home, 'many', 'ada'))
  assert.equal((await openPet(join(home, 'none'))).path, join(home, 'none', 'pet'))
  assert.equal(slug('../../Mochi 麻薯'), 'mochi-麻薯')
  assert.equal(slug('..'), 'pet')
})

/** The smallest block a camera could write: one pointer, one date. */
function exif(order: 'MM' | 'II', date: string) {
  const block = Buffer.alloc(64)
  const write = (value: number, offset: number, size: number) =>
    order === 'II' ? block.writeUIntLE(value, offset, size) : block.writeUIntBE(value, offset, size)
  block.write(order, 0, 'latin1')
  write(42, 2, 2)
  write(8, 4, 4)
  write(1, 8, 2)
  write(0x8769, 10, 2)
  write(26, 18, 4)
  write(1, 26, 2)
  write(0x9003, 28, 2)
  write(44, 36, 4)
  block.write(`${date}\0`, 44, 'latin1')
  return Buffer.concat([Buffer.from('Exif\0\0'), block])
}

test('the date is read from the photo, whichever way it was written', () => {
  for (const order of ['MM', 'II'] as const) {
    assert.equal(takenAt(exif(order, '2025:10:07 15:08:28')), '2025-10-07T15:08:28')
  }
  // iPhone files mention Exif once in their table of contents before the block itself.
  const iphone = Buffer.concat([
    Buffer.from('infe\0\0Exif\0\0\0\0\x15infe'),
    exif('MM', '2025:05:14 12:12:35'),
  ])
  assert.equal(takenAt(iphone), '2025-05-14T12:12:35')
  assert.equal(takenAt(exif('MM', '0000:00:00 00:00:00')), undefined)
  assert.equal(takenAt(exif('MM', '2025:10:07 15:08:28').subarray(0, 40)), undefined)
  assert.equal(takenAt(Buffer.from('no date here')), undefined)
})
