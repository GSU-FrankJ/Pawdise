import type { Pet, VoiceClip } from '../shared/pet.ts'
import { readVideo } from './api.ts'
import type { Search } from './useSearch.ts'
import { SURE } from './voice/find.ts'
import type { Player } from './voice/player.ts'

interface Props {
  pet: Pet
  player: Player
  /** Goes up whenever the player has finished loading, so the waveforms can be drawn. */
  loaded: number
  search: Search
  onToggle: (clip: VoiceClip) => void
  onRemove: (clip: VoiceClip) => void
}

export function Voice({ pet, player, loaded, search, onToggle, onRemove }: Props) {
  const clips = [...pet.voice].sort((a, b) => b.sure - a.sure)
  const row = (clip: VoiceClip) => (
    <Clip
      key={clip.id}
      clip={clip}
      loudness={loaded ? player.loudness(clip.id) : undefined}
      onPlay={() => {
        player.unlock()
        player.replay(clip.id)
      }}
      onToggle={() => onToggle(clip)}
      onRemove={() => onRemove(clip)}
    />
  )
  const sure = clips.filter((clip) => clip.sure >= SURE)
  const maybe = clips.filter((clip) => clip.sure < SURE)
  return (
    <>
      <p className="lead">
        {clips.length
          ? '从你拍的视频里剪下来的。打开的会在房间里用上。'
          : '还没有声音。从下面选几段视频，叫声会自己剪出来。'}
        全程在这台电脑上，不上传。
      </p>
      <ul className="list">{sure.map(row)}</ul>
      {maybe.length > 0 && (
        <>
          <h3 className="group">拿不准的</h3>
          <p className="proof">有时候是人在学猫叫。听一下，是猫就打开，不是就删掉。</p>
          <ul className="list">{maybe.map(row)}</ul>
        </>
      )}
      <SearchBox search={search} />
    </>
  )
}

interface ClipProps {
  clip: VoiceClip
  loudness?: number[]
  onPlay: () => void
  onToggle: () => void
  onRemove: () => void
}

function Clip({ clip, loudness, onPlay, onToggle, onRemove }: ClipProps) {
  return (
    <li className="clip" data-on={clip.on}>
      <button className="play" onClick={onPlay} aria-label={`听 ${clip.from}`}>
        <i aria-hidden />
        <Wave loudness={loudness} />
      </button>
      <div>
        {clip.note && <h3>{clip.note}</h3>}
        <p className="proof">
          {clip.from} 第 {clip.start.toFixed(1)} 秒，{Math.round(clip.sure * 100)}% 把握是猫
        </p>
        <div className="actions">
          <button aria-pressed={clip.on} onClick={onToggle}>
            用这声
          </button>
          <button onClick={onRemove}>删掉</button>
        </div>
      </div>
    </li>
  )
}

function Wave({ loudness = [] }: { loudness?: number[] }) {
  const bars = 28
  const at = (i: number) => {
    const part = loudness.slice(
      Math.floor((i * loudness.length) / bars),
      Math.max(1, Math.ceil(((i + 1) * loudness.length) / bars)),
    )
    return Math.max(0, ...part)
  }
  return (
    <svg viewBox={`0 0 ${bars * 3} 24`} preserveAspectRatio="none" aria-hidden>
      {Array.from({ length: bars }, (_, i) => {
        const height = Math.max(1, Math.round(at(i) * 11))
        return <rect key={i} x={i * 3} y={12 - height} width="2" height={height * 2} />
      })}
    </svg>
  )
}

function SearchBox({ search }: { search: Search }) {
  const { folder, progress, found, problem, running, start, stop } = search
  return (
    <section className="search">
      <h3 className="group">去视频里找</h3>
      {progress && (
        <div role="status">
          <progress value={progress.done} max={progress.total} />
          <p>
            听了 {progress.done} / {progress.total} 段，找到 {found.sure} 声
            {found.maybe > 0 && `，另有 ${found.maybe} 声拿不准`}
            {progress.skipped > 0 && `，${progress.skipped} 段没有声音或打不开`}。
          </p>
        </div>
      )}
      {problem && <p className="problem">没听成：{problem}</p>}
      <div className="actions">
        {running ? (
          <button onClick={stop}>停下</button>
        ) : (
          <>
            {folder.length > 0 && (
              <button
                onClick={() => start(folder.map((name) => ({ name, read: () => readVideo(name) })))}
              >
                听完文件夹里的 {folder.length} 段
              </button>
            )}
            <label className="button">
              选几段视频
              <input
                type="file"
                accept="video/*,audio/*"
                multiple
                onChange={({ target }) => {
                  const files = [...(target.files ?? [])]
                  target.value = ''
                  start(files.map((file) => ({ name: file.name, read: () => file.arrayBuffer() })))
                }}
              />
            </label>
          </>
        )}
      </div>
    </section>
  )
}
