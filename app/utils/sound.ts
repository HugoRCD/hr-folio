import type { Handle, PlayOptions } from '@anaarsonist/ruido'
import type { SoundName } from './atelier'

type Ruido = typeof import('@anaarsonist/ruido')

let ruido: Ruido | undefined
let loading: Promise<Ruido> | undefined

/** Load Ruido and the site's theme, in a chunk of their own. */
export function loadSound() {
  loading ??= Promise.all([import('@anaarsonist/ruido'), import('./atelier')]).then(([engine, { atelier }]) => {
    engine.setTheme(atelier)
    ruido = engine
    return engine
  }).catch((error) => {
    loading = undefined
    throw error
  })
  return loading
}

/** Start the audio from a click or a key press; `false` if the browser won't within 400ms. */
export async function unlockSound() {
  try {
    const engine = await loadSound()
    return await Promise.race([engine.unlock(), new Promise<false>(resolve => setTimeout(resolve, 400, false))])
  } catch {
    return false
  }
}

/** Whether the visitor has clicked or typed yet: before that a browser refuses to play anything. */
export const canSound = () => navigator.userActivation?.hasBeenActive !== false

/** Play one of the site's sounds. Silent while the sound is off. */
export function playSound(name: SoundName, options?: PlayOptions): Handle | undefined {
  if (ruido && canSound()) return ruido.play(name, options)
}

// two octaves of the pentatonic, in semitones, walked up and down without ever running out
const SCALE = [0, 2, 4, 7, 9, 12, 14, 16, 19, 21]
const TURN = SCALE.length - 1
let at = 0
let last = 0

/** The next note of the run played along links and rows: `1` up the page, `-1` down it. */
export function traceSound(direction: 1 | -1, options?: PlayOptions) {
  const now = performance.now()
  at = now - last > 1500 ? 6 : at + direction
  last = now
  const step = ((at % (TURN * 2)) + TURN * 2) % (TURN * 2)
  playSound('trace', { ...options, pitch: SCALE[step <= TURN ? step : TURN * 2 - step] })
}
