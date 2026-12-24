import { wallMinutes } from '~/utils/daylight'

// Off by default. Turned on, the chime under the page strikes, then again on each quarter hour while
// the page is in view. What a control sounds like is written on it (`data-ruido`) or played by its
// component; here is only what belongs to the whole page: links, page turns, the hour being set.
const QUARTER = 15 * 60 * 1000

export default defineNuxtPlugin((nuxtApp) => {
  const { enabled, restore } = useSound()
  const repeater = useRepeater()
  let next: ReturnType<typeof setTimeout> | undefined

  // loaded with the sound off too: Safari only starts audio from the click itself, which leaves no
  // time to fetch anything once the button is pressed
  let restoring = false
  onNuxtReady(async () => {
    restoring = true
    restore()
    restoring = false
    const ruido = await loadSound().catch(() => undefined)
    ruido?.setEnabled(enabled.value)
    if (enabled.value) resumeWatch()
  })

  function quarters() {
    clearTimeout(next)
    if (!enabled.value) return
    // to the next quarter on the clock: :00, :15, :30, :45
    next = setTimeout(() => {
      if (enabled.value && !document.hidden) repeater.chime({ quarter: true })
      quarters()
    }, QUARTER - (Date.now() % QUARTER) + 50)
  }
  quarters()

  // left on from a last visit: the browser stays silent until the first click or key press here
  const wake = () => {
    noteGesture()
    if (enabled.value) unlockSound().then(resumeWatch)
  }
  window.addEventListener('click', wake, { once: true, capture: true })
  window.addEventListener('keydown', wake, { once: true, capture: true })

  // sync: the chime starts inside the click itself, which is what lets the browser play it
  watch(enabled, (on) => {
    loadSound().then((ruido) => {
      ruido.setEnabled(enabled.value)
      if (enabled.value) resumeWatch()
    }).catch(() => {})
    if (!on) repeater.stop()
    else if (!restoring) repeater.chime()
    quarters()
  }, { flush: 'sync' })

  // links play a run of notes as the pointer moves over them: up the page is up the scale
  let from = 0
  let pointer = ''
  const onPointerOver = (event: PointerEvent) => {
    if (!enabled.value || event.pointerType !== 'mouse') return
    // a page scrolled under a still pointer fires this too, and would play a note for every row
    const still = pointer === (pointer = `${event.clientX},${event.clientY}`)
    if (still) return
    const link = (event.target as Element | null)?.closest('a')
    if (!link || link.contains(event.relatedTarget as Node | null)) return
    const { top, height } = link.getBoundingClientRect()
    const y = top + height / 2
    traceSound(y > from ? -1 : 1, { pan: (event.clientX / window.innerWidth - 0.5) * 0.7 })
    from = y
  }
  const onClick = (event: MouseEvent) => {
    const link = (event.target as Element | null)?.closest('a')
    if (link && !link.closest('[data-ruido]')) playSound('tap')
  }
  document.addEventListener('pointerover', onPointerOver, { passive: true })
  document.addEventListener('click', onClick, { capture: true, passive: true })

  nuxtApp.$router.afterEach((to, was) => {
    // pages that share a key are one page: the things, and each piece brought forward from them
    if (to.path !== was.path && !(to.meta.key && to.meta.key === was.meta.key)) playSound('turn')
  })

  // the crown and the sun's needle set the same hour: a tooth each quarter, a heavier one on the
  // hour, a gong as the sun crosses the horizon
  const preview = useState<number | null>('daylight-at', () => null)
  const daylight = useState<{ dark: boolean, place: { timeZone: string } } | undefined>('daylight')
  let tooth = -1
  watch(preview, (instant) => {
    if (instant === null) {
      playSound('select')
      return
    }
    const at = Math.floor(wallMinutes(instant, daylight.value?.place.timeZone ?? HOME_WHEREABOUTS.timeZone) / 15)
    if (at === tooth) return
    tooth = at
    stepSound('detent', { emphasis: at % 4 ? 'normal' : 'strong' })
  })
  watch(() => daylight.value?.dark, (dark) => {
    if (preview.value !== null) playSound('gong', { pitch: dark ? 0 : 4 })
  })

  if (import.meta.hot) {
    import.meta.hot.dispose(() => {
      clearTimeout(next)
      window.removeEventListener('click', wake, { capture: true })
      window.removeEventListener('keydown', wake, { capture: true })
      document.removeEventListener('pointerover', onPointerOver)
      document.removeEventListener('click', onClick, { capture: true })
    })
  }
})
