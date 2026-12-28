import { useCallback, useEffect, useRef, useState } from 'react'
import type { Pet } from '../shared/pet.ts'
import { changeClip, loadPet, removeClip, savePet } from './api.ts'
import { Habits } from './Habits.tsx'
import { Room, roomHour } from './Room.tsx'
import { Voice } from './Voice.tsx'
import { Cat } from './life/cat.ts'
import { drawIcon } from './pixel/cat.ts'
import { useSearch } from './useSearch.ts'
import { useWall } from './useWall.ts'
import { Player } from './voice/player.ts'

type Page = 'habits' | 'voice'

const PAGES: Record<Page, string> = { habits: '习惯', voice: '声音' }

export function App() {
  const [pet, setPet] = useState<Pet>()
  const [problem, setProblem] = useState('')

  useEffect(() => {
    loadPet().then(setPet, (error: Error) => setProblem(error.message))
  }, [])

  if (problem) return <p className="blank">家门打不开：{problem}</p>
  if (!pet) return <p className="blank">开灯……</p>
  return <Home pet={pet} onPet={setPet} />
}

function Home({ pet, onPet }: { pet: Pet; onPet: (pet: Pet) => void }) {
  const [cat] = useState(() => new Cat(pet.habits, roomHour()))
  const [player] = useState(() => new Player())
  const [now, setNow] = useState(cat.now)
  const [page, setPage] = useState<Page>()
  const [muted, setMuted] = useState(false)
  const [heard, setHeard] = useState(false)
  const [loaded, setLoaded] = useState(0)
  const [problem, setProblem] = useState('')
  const voice = useRef<string[]>([])
  const search = useSearch(onPet)
  const wall = useWall()

  useEffect(() => {
    voice.current = pet.voice.filter((clip) => clip.on).map((clip) => clip.id)
    player.load(pet.voice).then(
      () => setLoaded((count) => count + 1),
      (error: Error) => setProblem(error.message),
    )
  }, [pet.voice, player])

  useEffect(() => cat.learn(pet.habits), [pet.habits, cat])

  useEffect(() => {
    document.title = `${pet.name}的家`
    const icon = document.querySelector<HTMLLinkElement>('link[rel=icon]')
    if (icon) icon.href = drawIcon(pet.coat)
  }, [pet.name, pet.coat])

  const settle = (saved: Promise<Pet>) =>
    saved.then(onPet, (error: Error) => setProblem(error.message))
  const save = (change: Partial<Pet>) => {
    onPet({ ...pet, ...change })
    void settle(savePet(change))
  }

  const meow = useCallback(() => {
    if (player.busy) return
    cat.stir()
    player.meow(voice.current)
  }, [cat, player])

  return (
    <main
      className="home"
      data-open={page !== undefined}
      onClickCapture={() => {
        player.unlock()
        setHeard(true)
      }}
    >
      <section className="view">
        <Room
          cat={cat}
          coat={pet.coat}
          name={pet.name}
          wall={wall}
          player={player}
          onMeow={meow}
          onNow={setNow}
        />
        <footer className="bar">
          <div className="now">
            <Name pet={pet} onChange={save} />
            <p key={now}>{heard || !voice.current.length ? now : '点一下小猫，听听叫声'}</p>
          </div>
          <nav>
            <button
              className="call"
              onClick={() => {
                if (cat.call(roomHour())) meow()
              }}
            >
              喊一声
            </button>
            {(Object.keys(PAGES) as Page[]).map((key) => (
              <button
                key={key}
                aria-pressed={page === key}
                onClick={() => setPage(page === key ? undefined : key)}
              >
                {PAGES[key]}
              </button>
            ))}
            <button
              aria-pressed={muted}
              onClick={() => {
                player.muted = !muted
                setMuted(!muted)
              }}
            >
              静音
            </button>
          </nav>
        </footer>
        {problem && (
          <p className="problem" role="alert" onClick={() => setProblem('')}>
            {problem}
          </p>
        )}
      </section>
      {page && (
        <aside className="book" aria-label={PAGES[page]}>
          <header>
            <h2>{PAGES[page]}</h2>
            <button onClick={() => setPage(undefined)}>合上</button>
          </header>
          {page === 'habits' ? (
            <Habits
              pet={pet}
              onChange={(habits) => save({ habits })}
              onShow={(habit) => cat.start(habit, roomHour())}
            />
          ) : (
            <Voice
              pet={pet}
              player={player}
              loaded={loaded}
              search={search}
              onToggle={(clip) => settle(changeClip(clip, { on: !clip.on }))}
              onRemove={(clip) => settle(removeClip(clip))}
            />
          )}
        </aside>
      )}
    </main>
  )
}

function Name({ pet, onChange }: { pet: Pet; onChange: (change: Partial<Pet>) => void }) {
  const [draft, setDraft] = useState(pet.name)
  useEffect(() => setDraft(pet.name), [pet.name])
  const done = () => {
    const name = draft.trim()
    if (name && name !== pet.name) onChange({ name })
    else setDraft(pet.name)
  }
  return (
    <input
      className="name"
      aria-label="名字"
      value={draft}
      size={Math.max(
        2,
        [...draft].reduce((sum, letter) => sum + (letter > '\u2e80' ? 2 : 1), 0),
      )}
      maxLength={24}
      onChange={(event) => setDraft(event.target.value)}
      onBlur={done}
      onKeyDown={(event) => event.key === 'Enter' && event.currentTarget.blur()}
    />
  )
}
