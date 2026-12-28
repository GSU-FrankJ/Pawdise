import type { Coat, Pose } from '../../shared/pet.ts'
import { CAT_FEET, type Look, drawCat } from './cat.ts'
import { type Light, LightMap, lightAt } from './light.ts'
import { Paper, ink } from './paper.ts'
import { ROOM_HEIGHT, ROOM_WIDTH, type Room, paintRoom, toyMouse } from './room.ts'

/** From the feet to the middle of the head, facing right. */
const HEADS: Record<Pose, [number, number]> = {
  sit: [0, -30],
  back: [0, -29],
  groom: [0, -27],
  loaf: [11, -17],
  curl: [10, -10],
  sprawl: [11, -11],
  bellyup: [-16, -7],
  eat: [11, -8],
  play: [11, -12],
  walk: [12, -24],
}

export function headAt({ pose, facing }: Look, x: number, y: number) {
  const [aside, up] = HEADS[pose]
  return { x: x + (facing === 'left' ? -aside : aside), y: y + up }
}

/** Puts the room, its light and the cat together, one frame at a time. */
export class Scene {
  readonly paper = new Paper(ROOM_WIDTH, ROOM_HEIGHT)
  private readonly coat: Coat
  private readonly photos: readonly (Paper | undefined)[]
  private painted?: { at: string; light: Light; room: Room; map: LightMap }

  constructor(coat: Coat, photos: readonly (Paper | undefined)[]) {
    this.coat = coat
    this.photos = photos
  }

  draw(look: Look, x: number, y: number, hour: number, month: number) {
    const { light, room, map } = this.roomAt(hour, month)
    map.lay(room.back, this.paper)
    this.paper.draw(room.shining, 0, 0)

    const layers = room.floor.map(({ sheet, ground }) => ({
      ground,
      lay: () => map.lay(sheet, this.paper),
    }))
    layers.push({ ground: y, lay: () => this.layCat(look, x, y, light, map) })
    layers.sort((a, b) => a.ground - b.ground).forEach(({ lay }) => lay())
  }

  private layCat(look: Look, x: number, y: number, light: Light, map: LightMap) {
    const glint = light.dark ? ink(this.coat.eyes) : 0
    map.lay(drawCat(look, this.coat), this.paper, x - CAT_FEET.x, y - CAT_FEET.y, glint)
    if (look.pose !== 'play') return
    const left = look.facing === 'left'
    const mouse = toyMouse(look.beat % 27 > 17)
    map.lay(left ? mouse.mirrored() : mouse, this.paper, x + (left ? -36 : 22), y - 8)
  }

  /** The room itself only changes with the light, so it is painted once a minute. */
  private roomAt(hour: number, month: number) {
    const at = `${month} ${hour.toFixed(2)}`
    if (this.painted?.at === at) return this.painted
    const light = lightAt(hour)
    const room = paintRoom(light, month, this.photos)
    const map = new LightMap(ROOM_WIDTH, ROOM_HEIGHT, light.tint, room.glows)
    return (this.painted = { at, light, room, map })
  }
}
