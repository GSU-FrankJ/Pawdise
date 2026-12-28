import assert from 'node:assert/strict'
import { test } from 'node:test'
import type { Photo } from '../shared/pet.ts'
import { miniature } from '../src/pixel/miniature.ts'
import { cropAround, pickPhotos } from '../src/wall.ts'

const album: Photo[] = Array.from({ length: 40 }, (_, i) => ({
  name: `${i}.jpg`,
  taken: `2025-06-${String(1 + Math.floor(i / 4)).padStart(2, '0')}T12:00:00`,
}))
const names = (photos: Photo[]) => photos.map(({ name }) => name)

test('six different photos, no two of the same day', () => {
  for (let i = 0; i < 50; i++) {
    const picked = pickPhotos(album, new Set(), 6)
    assert.equal(new Set(names(picked)).size, 6)
    assert.equal(new Set(picked.map(({ taken }) => taken?.slice(0, 10))).size, 6)
  }
})

test('photos nobody has seen yet come first', () => {
  const fresh = ['3.jpg', '9.jpg', '14.jpg', '22.jpg', '27.jpg', '39.jpg']
  const seen = new Set(names(album).filter((name) => !fresh.includes(name)))
  assert.deepEqual(names(pickPhotos(album, seen, 6)).sort(), [...fresh].sort())
})

test('one busy day still fills the wall, and a small album hangs whole', () => {
  const day = album.slice(0, 4)
  assert.equal(pickPhotos([...day, ...album.slice(4, 6)], new Set(), 6).length, 6)
  assert.equal(pickPhotos(day, new Set(names(day)), 6).length, 4)
  assert.deepEqual(pickPhotos([], new Set(), 6), [])
})

test('the crop is a square around the pet that stays inside the photo', () => {
  for (const focus of [
    undefined,
    [0.5, 0.5, 0.8, 0.7],
    [0, 0, 0.2, 0.1],
    [0.1, 0.8, 1, 1],
  ] as const) {
    const { x, y, side } = cropAround(1350, 1800, focus && [...focus])
    assert.ok(x >= 0 && y >= 0 && x + side <= 1350 && y + side <= 1800)
  }
  const { x, y, side } = cropAround(1000, 1000, [0.4, 0.4, 0.6, 0.6])
  assert.deepEqual([x, y, side].map(Math.round), [392, 392, 216])
})

test('the little picture keeps to a few colours', () => {
  const side = 72
  const rgba = new Uint8ClampedArray(side * side * 4)
  for (let i = 0; i < side * side; i++) {
    rgba.set([i % side, Math.floor(i / side) * 3, (i * 7) % 256, 255], i * 4)
  }
  const { px, width, height } = miniature(rgba, side, 18)
  assert.deepEqual([width, height], [18, 18])
  assert.ok(new Set(px).size <= 7)
  assert.ok(px.every((color) => color >>> 24 === 255))
})
