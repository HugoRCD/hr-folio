import type { Handle, PlayOptions } from '@anaarsonist/ruido'
import type { SoundName, Tool } from './atelier'

type Ruido = typeof import('@anaarsonist/ruido')

let ruido: Ruido | undefined
let bench: typeof import('./atelier') | undefined
let loading: Promise<Ruido> | undefined

/** Load Ruido and the site's theme, in a chunk of their own, and listen for `data-ruido`. */
export function loadSound() {
  loading ??= Promise.all([import('@anaarsonist/ruido'), import('./atelier')]).then(([engine, theme]) => {
    engine.setTheme(theme.atelier)
    engine.bind()
    bench = theme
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
  const started = loadSound().then(engine => engine.unlock()).catch(() => false)
  return await Promise.race([started, new Promise<false>(resolve => setTimeout(resolve, 400, false))])
}

let gestured = false

/** Note a first click or key press, for the browsers that don't keep count (see canSound). */
export const noteGesture = () => {
  gestured = true
}

/** Whether the visitor has clicked or typed yet: nothing is played before that. */
export const canSound = () => navigator.userActivation?.hasBeenActive ?? gestured

// where the clipboard can't be written to directly: a page that isn't served securely, an older browser
function copySelected(text: string) {
  const field = document.createElement('textarea')
  field.value = text
  field.readOnly = true
  field.style.cssText = 'position:fixed;opacity:0'
  document.body.append(field)
  field.select()
  const copied = document.execCommand('copy')
  field.remove()
  return copied
}

/** Copy a text, and be heard only once it is really on the clipboard. */
export async function copyText(text: string) {
  try {
    await navigator.clipboard.writeText(text)
  } catch {
    if (!copySelected(text)) return false
  }
  playSound('success')
  return true
}

/** Play one of the site's sounds. Silent while the sound is off. */
export function playSound(name: SoundName, options?: PlayOptions): Handle | undefined {
  if (ruido && canSound()) return ruido.play(name, options)
}

let stepped = 0

/** Play one of a series (teeth, cards): the quicker they come, the softer each one is. */
export function stepSound(name: SoundName, options?: PlayOptions) {
  const now = performance.now()
  const volume = 0.35 + 0.65 * Math.min(1, (now - stepped) / 220)
  stepped = now
  playSound(name, { ...options, volume })
}

const CARDS = [7, 4, 2, 0, -3, -5, -3, 0, 2, 4]

/** The card at `index` in a drawer: each has its own note, a step away from its neighbours'. */
export function cardSound(index: number, options?: PlayOptions) {
  stepSound('card', { ...options, pitch: CARDS[index % CARDS.length] })
}

let ear: Handle | undefined
let listening = false

/** Hold the movement to the ear, or put it back. */
export async function hearWatch(on: boolean) {
  listening = on
  ear?.release()
  ear = undefined
  if (!on || !ruido?.isEnabled() || !canSound()) return
  // awake and settled first, or the beat falls behind the drawing; and a pointer passing by is not listening
  if (!await ruido.unlock().catch(() => false)) return
  await new Promise(resolve => setTimeout(resolve, 150))
  if (listening && !ear) ear = ruido.start('watch' satisfies SoundName)
}

/** The sound has just become available: whoever was already listening to the movement hears it. */
export const resumeWatch = () => {
  if (listening && !ear?.playing) hearWatch(true)
}

const held = new Map<Tool, { handle: Handle, still?: ReturnType<typeof setTimeout> }>()

/** Whether anything would be heard right now. */
export const hearing = () => Boolean(ruido?.isEnabled() && canSound())

/** A tool or the paper moving at `speed` px/s: call it on every frame it moves. It lets go once it is still. */
export function moveHand(tool: Tool, speed: number, at?: { pan?: number, volume?: number }) {
  if (!ruido || !hearing()) return
  let hand = held.get(tool)
  if (!hand?.handle.playing) held.set(tool, hand = { handle: ruido.start(tool satisfies SoundName), still: hand?.still })
  bench?.moveTool(tool, speed, at)
  clearTimeout(hand.still)
  hand.still = setTimeout(() => {
    hand.handle.release()
    held.delete(tool)
  }, 200)
}

/** What is typed, in pencil: a letter is written, or rubbed out. For `beforeinput`. */
export function writeSound(event: Event) {
  const { inputType, data } = event as InputEvent
  if (inputType.startsWith('delete')) playSound('rubout')
  else if (data?.trim()) playSound('type')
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
