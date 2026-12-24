import type { Handle } from '@anaarsonist/ruido'

// The chime under the page: two gongs struck one after the other, the high one then the low one.
// The sound is the theme's `chime` cue (utils/atelier); this keeps the drawing in time with it.
type Gong = 'low' | 'high'

const LEAD = 0.3 // the slide is pushed home before the first blow
const BLOWS: { at: number, gong: Gong }[] = [{ at: 0, gong: 'high' }, { at: 0.62, gong: 'low' }]

let playing: Handle | undefined
let timers: ReturnType<typeof setTimeout>[] = []
let run = 0

export function useRepeater() {
  // for the drawing: which hammer is down, and whether the slide is pushed in
  const hammer = useState<Gong | null>('repeater-hammer', () => null)
  const striking = useState<boolean>('repeater-striking', () => false)
  const length = useState<number>('repeater-length', () => BLOWS.at(-1)!.at) // seconds, first blow to last

  function stop() {
    run++
    timers.forEach(clearTimeout)
    timers = []
    hammer.value = null
    striking.value = false
    playing?.stop()
    playing = undefined
  }

  /** Strike the two notes. Silent, it is only seen; `quarter`, only the gongs are heard, softly. */
  async function chime({ silent = false, quarter = false } = {}) {
    stop()
    const mine = run
    // started before anything is scheduled, so the hammers and the notes fall together
    const heard = !silent && canSound() && await unlockSound()
    if (mine !== run) return
    if (heard) playing = playSound('chime', quarter ? { emphasis: 'subtle', volume: 0.7 } : undefined)
    striking.value = true
    for (const b of BLOWS) {
      timers.push(setTimeout(() => (hammer.value = b.gong), (LEAD + b.at) * 1000))
      timers.push(setTimeout(() => (hammer.value = null), (LEAD + b.at) * 1000 + 110))
    }
    timers.push(setTimeout(() => (striking.value = false), (LEAD + length.value) * 1000 + 300))
  }

  return { hammer, striking, length, lead: LEAD, chime, stop }
}
