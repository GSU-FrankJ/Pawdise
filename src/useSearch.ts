import { useEffect, useRef, useState } from 'react'
import type { Pet } from '../shared/pet.ts'
import { listVideos, saveClip } from './api.ts'
import { SURE } from './voice/find.ts'
import { type Progress, type Source, listen } from './voice/listen.ts'

export type Search = ReturnType<typeof useSearch>

/** Looks for meows in the background, so the room can stay open meanwhile. */
export function useSearch(onPet: (pet: Pet) => void) {
  const [folder, setFolder] = useState<string[]>([])
  const [progress, setProgress] = useState<Progress>()
  const [found, setFound] = useState({ sure: 0, maybe: 0 })
  const [problem, setProblem] = useState('')
  const [running, setRunning] = useState(false)
  const controller = useRef<AbortController>(undefined)

  useEffect(() => {
    listVideos().then(
      (videos) => setFolder(videos.map(({ name }) => name)),
      () => setFolder([]),
    )
    return () => controller.current?.abort()
  }, [])

  const start = async (sources: Source[]) => {
    if (!sources.length || running) return
    controller.current = new AbortController()
    setRunning(true)
    setFound({ sure: 0, maybe: 0 })
    setProblem('')
    const keep = async (source: Source, meow: Parameters<typeof saveClip>[1]) => {
      const kind = meow.sure >= SURE ? 'sure' : 'maybe'
      onPet(await saveClip(source.name, meow, kind === 'sure'))
      setFound((count) => ({ ...count, [kind]: count[kind] + 1 }))
    }
    try {
      await listen(sources, keep, setProgress, controller.current.signal)
    } catch (error) {
      setProblem((error as Error).message)
    } finally {
      setRunning(false)
    }
  }

  return {
    folder,
    progress,
    found,
    problem,
    running,
    start,
    stop: () => controller.current?.abort(),
  }
}
