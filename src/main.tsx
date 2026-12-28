import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { App } from './App.tsx'
import './styles.css'

/** A pixel font only looks right when each of its pixels covers whole pixels of the screen. */
function fitFont() {
  const density = window.devicePixelRatio
  const { style } = document.documentElement
  for (const [name, size] of [
    ['small', 1],
    ['text', 1.25],
    ['body', 1.5],
    ['big', 2],
  ] as const) {
    const pixels = Math.max(1, Math.round(size * density))
    style.setProperty(`--${name}`, `${(12 * pixels) / density}px`)
  }
}

fitFont()
window.addEventListener('resize', fitFont)

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
)
