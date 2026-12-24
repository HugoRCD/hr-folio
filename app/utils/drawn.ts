// What the page draws, heard as it is drawn. Every line on it is a stroke whose dash runs from one
// end to the other, so its own animation says where the pencil is and how fast it goes: nothing here
// is timed by hand, and a line drawn slower is heard slower.
type Mark = {
  animation: Animation
  effect: KeyframeEffect
  rub: boolean
  was: number
  /** px drawn for the whole of its progress; a letter has none */
  length: number
  /** where its point is on the screen, at a share of its progress */
  tip: (p: number) => DOMPoint
}

const LETTERS = 420 // px/s, a figure being written
const STROKES = 9 // a second, when it is

function mark(animation: Animation): Mark | undefined {
  const effect = animation.effect as KeyframeEffect | null
  const el = effect?.target
  if (!effect || !el || effect.getTiming().iterations === Infinity) return
  const frames = effect.getKeyframes()
  const first = frames[0]!
  const last = frames.at(-1)!
  const base = { animation, effect, was: 0, rub: false }
  if (el instanceof SVGGeometryElement && last.strokeDashoffset !== undefined) {
    const from = Number.parseFloat(String(first.strokeDashoffset ?? 1))
    const to = Number.parseFloat(String(last.strokeDashoffset))
    const matrix = el.getScreenCTM()
    const whole = el.getTotalLength()
    if (!matrix || !whole) return
    return {
      ...base,
      rub: to > from,
      length: Math.abs(to - from) * whole * Math.hypot(matrix.a, matrix.b),
      tip: p => el.getPointAtLength((1 - from - (to - from) * p) * whole).matrixTransform(el.getScreenCTM()!),
    }
  }
  if (el instanceof SVGTextElement && Number(last.opacity) === 1) {
    return { ...base, length: 0, tip: () => new DOMPoint(el.getBoundingClientRect().left, el.getBoundingClientRect().top) }
  }
  // a rule in the page itself, drawn by its width
  if (el instanceof HTMLElement && last.transform !== undefined) {
    const { left, top, width } = el.parentElement!.getBoundingClientRect()
    return { ...base, length: el.offsetWidth, tip: p => new DOMPoint(left + width - el.offsetWidth * (1 - p), top) }
  }
}

const NEAR = 260 // px: how far from the pointer a pencil is still heard
const runs = new WeakMap<Element, number>()

/**
 * Hear the lines in `root` being drawn, or rubbed out, for as long as they are. With `from`, only
 * from there: what is close to the pointer.
 */
export function hearDrawing(root: Element | null | undefined, from?: () => { x: number, y: number }) {
  if (!root || !hearing()) return
  const run = (runs.get(root) ?? 0) + 1
  runs.set(root, run)
  let marks: Mark[] | undefined
  let rubbed = false
  let last = 0
  const frame = (now: number) => {
    if (runs.get(root) !== run) return
    marks ??= root.getAnimations({ subtree: true }).flatMap(a => (a.playState === 'running' && mark(a)) || [])
    const dt = Math.max(0.004, (now - last) / 1000)
    last = now
    const hands = { pencil: { speed: 0, x: 0, volume: 1 }, eraser: { speed: 0, x: 0, volume: 1 } }
    marks = marks.filter((m) => {
      const p = m.effect.getComputedTiming().progress ?? m.was
      const moved = p - m.was
      m.was = p
      if (moved > 0) {
        const at = m.tip(p)
        const hand = hands[m.rub ? 'eraser' : 'pencil']
        const speed = m.length ? (moved * m.length) / dt : p < 0.6 ? LETTERS * Math.abs(Math.sin(now / 1000 * Math.PI * STROKES)) : 0
        const seen = at.x >= 0 && at.x <= innerWidth && at.y >= 0 && at.y <= innerHeight
        const ear = from?.()
        const volume = ear ? Math.max(0, 1 - (Math.hypot(at.x - ear.x, at.y - ear.y) / NEAR) ** 2) : 1
        // one hand, one pencil: of the lines that move together, the fastest is the one heard
        if (seen && volume && speed > hand.speed) Object.assign(hand, { speed, x: at.x, volume })
      }
      return m.animation.playState === 'running'
    })
    for (const tool of ['pencil', 'eraser'] as const) {
      const { speed, x, volume } = hands[tool]
      if (speed) moveHand(tool, speed, { pan: (x / innerWidth - 0.5) * 0.8, volume })
    }
    rubbed ||= hands.eraser.speed > 0
    if (marks.length) requestAnimationFrame(frame)
    else if (rubbed && !from) playSound('dust')
  }
  requestAnimationFrame((now) => {
    last = now
    requestAnimationFrame(frame)
  })
}
