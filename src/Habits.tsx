import { useEffect, useRef, useState } from 'react'
import { type Coat, type Habit, PARTS, type Pet, type Pose } from '../shared/pet.ts'
import { CAT_HEIGHT, CAT_WIDTH, STILL, drawCat } from './pixel/cat.ts'

interface Props {
  pet: Pet
  onChange: (habits: Habit[]) => void
  onShow: (habit: Habit) => void
}

const month = (date: string) => `${date.slice(0, 4)} 年 ${Number(date.slice(5, 7))} 月`

export function Habits({ pet, onChange, onShow }: Props) {
  const { album } = pet
  const beat = useBeat()
  const judge = (habit: Habit, verdict: Habit['verdict']) =>
    onChange(
      pet.habits.map((other) =>
        other.id === habit.id
          ? { ...habit, verdict: habit.verdict === verdict ? undefined : verdict }
          : other,
      ),
    )

  if (!pet.habits.length) {
    return (
      <p className="empty">
        还没有记下的习惯。从照片里读习惯这一步还在做，现在先过着普通小猫的一天。
      </p>
    )
  }
  return (
    <>
      <p className="lead">
        {album &&
          `从 ${month(album.from)}到 ${month(album.to)}的 ${album.photos} 张照片、${album.videos} 段视频里看出来的。`}
        同一件事在三个以上不同的日子见过才算。你最清楚，不像的就点掉。
      </p>
      <ul className="list">
        {pet.habits.map((habit) => (
          <li key={habit.id} className="habit" data-verdict={habit.verdict}>
            <PoseStamp coat={pet.coat} pose={habit.pose} beat={beat} />
            <div>
              <h3>{habit.text}</h3>
              <p className="proof">{habit.proof}</p>
              <p className="tags">
                <span>{habit.days} 天</span>
                {PARTS.filter(({ part }) => habit.parts.includes(part)).map(({ part, label }) => (
                  <span key={part}>{label}</span>
                ))}
              </p>
              <div className="actions">
                <button onClick={() => onShow(habit)} disabled={habit.verdict === 'no'}>
                  看看
                </button>
                <button aria-pressed={habit.verdict === 'yes'} onClick={() => judge(habit, 'yes')}>
                  像
                </button>
                <button aria-pressed={habit.verdict === 'no'} onClick={() => judge(habit, 'no')}>
                  不像
                </button>
              </div>
            </div>
          </li>
        ))}
      </ul>
    </>
  )
}

function useBeat() {
  const [beat, setBeat] = useState(0)
  useEffect(() => {
    if (matchMedia('(prefers-reduced-motion: reduce)').matches) return
    const timer = setInterval(() => setBeat((value) => value + 1), 150)
    return () => clearInterval(timer)
  }, [])
  return beat
}

function PoseStamp({ coat, pose, beat }: { coat: Coat; pose: Pose; beat: number }) {
  const canvas = useRef<HTMLCanvasElement>(null)
  useEffect(() => {
    const asleep = pose === 'curl' || pose === 'bellyup' || pose === 'sprawl'
    const paper = drawCat(
      { ...STILL, pose, beat, eyes: asleep ? 'shut' : 'open', sway: Math.sin(beat / 5) },
      coat,
    )
    const image = new ImageData(new Uint8ClampedArray(paper.px.buffer), CAT_WIDTH, CAT_HEIGHT)
    canvas.current!.getContext('2d')!.putImageData(image, 0, 0)
  }, [coat, pose, beat])
  return <canvas ref={canvas} width={CAT_WIDTH} height={46} aria-hidden />
}
