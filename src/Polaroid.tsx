import { type CSSProperties, useRef } from 'react'
import type { Hung } from './useWall.ts'

interface Props {
  hung: Hung
  /** Where it hangs, so it comes from there. */
  from: DOMRect
  onClose: () => void
}

const weekday = new Intl.DateTimeFormat('zh-CN', { weekday: 'long' })
const clock = new Intl.DateTimeFormat('zh-CN', {
  hour: 'numeric',
  minute: '2-digit',
  hour12: true,
  dayPeriod: 'short',
})

/** A photo taken off the line for a closer look. Clicking anywhere, or Esc, hangs it back. */
export function Polaroid({ hung: { photo, url }, from, onClose }: Props) {
  const dialog = useRef<HTMLDialogElement>(null)
  const { taken } = photo
  const then = taken && new Date(taken)
  return (
    <dialog
      ref={dialog}
      className="polaroid"
      style={
        {
          '--from-x': `${from.x + from.width / 2 - innerWidth / 2}px`,
          '--from-y': `${from.y + from.height / 2 - innerHeight / 2}px`,
        } as CSSProperties
      }
      onClick={() => dialog.current?.close()}
      onClose={onClose}
    >
      {/* Opened once the picture is there, so the frame already has its final size. */}
      <img
        src={url}
        alt={photoLabel(taken)}
        onLoad={() => !dialog.current?.open && dialog.current?.showModal()}
      />
      <p>
        {then && (
          <>
            <time dateTime={taken}>{taken.slice(0, 10)}</time>
            <span>
              {weekday.format(then)} {clock.format(then)}
            </span>
          </>
        )}
      </p>
    </dialog>
  )
}

export const photoLabel = (taken?: string) => (taken ? `${taken.slice(0, 10)} 的照片` : '一张照片')
