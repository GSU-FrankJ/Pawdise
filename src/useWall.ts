import { useEffect, useState } from 'react'
import type { Photo } from '../shared/pet.ts'
import { listPhotos, photoUrl } from './api.ts'
import { miniature } from './pixel/miniature.ts'
import type { Paper } from './pixel/paper.ts'
import { PHOTO, PHOTOS_ON_WALL } from './pixel/room.ts'
import { cropAround, pickPhotos } from './wall.ts'

export interface Hung {
  photo: Photo
  url: string
  small: Paper
}

const SEEN = 'pawdise.seen'
const SIDE = PHOTO.picture * 4

/** Different photos every time the page opens. A place stays empty until its photo has loaded. */
export function useWall() {
  const [wall, setWall] = useState<(Hung | undefined)[]>([])
  useEffect(() => {
    let left = false
    const hangAll = async () => {
      const photos = choose(await listPhotos())
      if (left) return
      setWall(photos.map(() => undefined))
      photos.forEach(async (photo, i) => {
        const hung = await hang(photo).catch(() => undefined)
        if (!left) setWall((wall) => wall.with(i, hung))
      })
    }
    // Without photos it is still her room, only with a bare wall.
    hangAll().catch(() => undefined)
    return () => {
      left = true
    }
  }, [])
  return wall
}

function choose(photos: Photo[]) {
  const seen = new Set<string>(JSON.parse(localStorage.getItem(SEEN) ?? '[]'))
  const picked = pickPhotos(photos, seen, PHOTOS_ON_WALL)
  for (const { name } of picked) seen.add(name)
  const all = photos.every(({ name }) => seen.has(name))
  localStorage.setItem(SEEN, JSON.stringify(all ? picked.map(({ name }) => name) : [...seen]))
  return picked
}

async function hang(photo: Photo): Promise<Hung> {
  const url = photoUrl(photo)
  const image = new Image()
  image.src = url
  await image.decode()
  const { x, y, side } = cropAround(image.naturalWidth, image.naturalHeight, photo.focus)
  const context = new OffscreenCanvas(SIDE, SIDE).getContext('2d')!
  context.imageSmoothingQuality = 'high'
  context.drawImage(image, x, y, side, side, 0, 0, SIDE, SIDE)
  const { data } = context.getImageData(0, 0, SIDE, SIDE)
  return { photo, url, small: miniature(data, SIDE, PHOTO.picture) }
}
