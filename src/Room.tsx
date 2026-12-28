import { useEffect, useMemo, useRef, useState } from 'react'
import type { Coat } from '../shared/pet.ts'
import { Polaroid, photoLabel } from './Polaroid.tsx'
import type { Cat } from './life/cat.ts'
import { lightAt } from './pixel/light.ts'
import { PHOTO, ROOM_HEIGHT, ROOM_WIDTH, photoAt } from './pixel/room.ts'
import { Scene, headAt } from './pixel/scene.ts'
import type { Hung } from './useWall.ts'
import type { Player } from './voice/player.ts'

const FRAMES_PER_SECOND = 14

/** The time in the room is the time where you are. `?hour=21` looks at another one. */
export function roomHour() {
  const asked = Number(new URLSearchParams(location.search).get('hour') ?? NaN)
  if (asked >= 0 && asked < 24) return asked
  const now = new Date()
  return now.getHours() + now.getMinutes() / 60
}

const percent = (value: number, of: number) => `${(value / of) * 100}%`

interface Props {
  cat: Cat
  coat: Coat
  name: string
  wall: (Hung | undefined)[]
  player: Player
  onMeow: () => void
  /** What the cat is up to, whenever that changes. */
  onNow: (now: string) => void
}

export function Room({ cat, coat, name, wall, player, onMeow, onNow }: Props) {
  const stage = useRef<HTMLDivElement>(null)
  const canvas = useRef<HTMLCanvasElement>(null)
  const pet = useRef<HTMLButtonElement>(null)
  const bubble = useRef<HTMLDivElement>(null)
  const scale = useRoomScale(stage)
  const scene = useMemo(
    () =>
      new Scene(
        coat,
        wall.map((hung) => hung?.small),
      ),
    [coat, wall],
  )
  const [open, setOpen] = useState<{ hung: Hung; from: DOMRect }>()

  useEffect(() => {
    const context = canvas.current!.getContext('2d')!
    const image = context.createImageData(ROOM_WIDTH, ROOM_HEIGHT)
    let last = performance.now()
    let request = 0

    const draw = (now: number) => {
      request = requestAnimationFrame(draw)
      if (now - last < 1000 / FRAMES_PER_SECOND) return
      const seconds = Math.min(0.25, (now - last) / 1000)
      last = now

      const hour = roomHour()
      if (cat.tick(seconds, hour) === 'meow') onMeow()
      onNow(cat.now)

      const look = cat.look(lightAt(hour).dark, player.mouth())
      scene.draw(look, cat.x, cat.y, hour, new Date().getMonth())
      new Uint32Array(image.data.buffer).set(scene.paper.px)
      context.putImageData(image, 0, 0)

      const head = headAt(look, cat.x, cat.y)
      const touch = pet.current!.style
      touch.left = percent(cat.x - 24, ROOM_WIDTH)
      touch.top = percent(head.y - 10, ROOM_HEIGHT)
      touch.height = percent(cat.y - head.y + 14, ROOM_HEIGHT)
      bubble.current!.style.left = percent(head.x, ROOM_WIDTH)
      bubble.current!.style.top = percent(head.y - 13, ROOM_HEIGHT)
      bubble.current!.dataset.on = String(player.busy)
    }
    request = requestAnimationFrame(draw)
    return () => cancelAnimationFrame(request)
  }, [cat, scene, player, onMeow, onNow])

  return (
    <div className="stage" ref={stage}>
      <div className="room" style={{ width: ROOM_WIDTH * scale, height: ROOM_HEIGHT * scale }}>
        <canvas ref={canvas} width={ROOM_WIDTH} height={ROOM_HEIGHT} aria-hidden />
        {wall.map(
          (hung, i) =>
            hung && (
              <button
                key={hung.url}
                className="photo"
                aria-label={photoLabel(hung.photo.taken)}
                style={{
                  left: percent(photoAt(i).x, ROOM_WIDTH),
                  top: percent(photoAt(i).y, ROOM_HEIGHT),
                  width: percent(PHOTO.width, ROOM_WIDTH),
                  height: percent(PHOTO.height, ROOM_HEIGHT),
                }}
                onClick={({ currentTarget }) =>
                  setOpen({ hung, from: currentTarget.getBoundingClientRect() })
                }
              />
            ),
        )}
        <button ref={pet} className="pet" aria-label={`摸摸${name}`} onClick={onMeow} />
        <div ref={bubble} className="bubble" aria-hidden>
          喵
        </div>
      </div>
      {open && <Polaroid {...open} onClose={() => setOpen(undefined)} />}
    </div>
  )
}

/** The largest size at which every pixel of the room still covers whole pixels of the screen. */
function useRoomScale(stage: React.RefObject<HTMLDivElement | null>) {
  const [scale, setScale] = useState(0)
  useEffect(() => {
    const box = stage.current!
    const observer = new ResizeObserver(() => {
      const density = window.devicePixelRatio
      const room = Math.min(box.clientWidth / ROOM_WIDTH, box.clientHeight / ROOM_HEIGHT)
      setScale(Math.max(1, Math.floor(room * density)) / density)
    })
    observer.observe(box)
    return () => observer.disconnect()
  }, [stage])
  return scale
}
