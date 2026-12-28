import type { Photo } from '../shared/pet.ts'

/**
 * Photos to hang up, ones nobody has seen yet first. Never two of the same day while there are
 * days enough, or a single afternoon with a pumpkin would fill the wall.
 */
export function pickPhotos(
  photos: readonly Photo[],
  seen: ReadonlySet<string>,
  count: number,
  random: () => number = Math.random,
): Photo[] {
  const shuffled = photos
    .map((photo) => ({ photo, order: random() + (seen.has(photo.name) ? 1 : 0) }))
    .sort((a, b) => a.order - b.order)
    .map(({ photo }) => photo)
  const days = new Set<string>()
  const apart = shuffled.filter(({ name, taken }) => {
    const day = taken?.slice(0, 10) ?? name
    return !days.has(day) && days.add(day)
  })
  return [...new Set([...apart, ...shuffled])].slice(0, count)
}

/** The square to cut out for the little picture: around the pet, but never past the edge. */
export function cropAround(
  width: number,
  height: number,
  [left, top, right, bottom]: NonNullable<Photo['focus']> = [0, 0, 1, 1],
) {
  const pet = Math.max((right - left) * width, (bottom - top) * height)
  const side = Math.min(width, height, pet * 1.08)
  const place = (middle: number, length: number) =>
    Math.max(0, Math.min(length - side, middle * length - side / 2))
  return { x: place((left + right) / 2, width), y: place((top + bottom) / 2, height), side }
}
