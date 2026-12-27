const STEPS = 24

/**
 * How a hand goes along a stroke: `at`, how far along it is at a share of its time (it slows into a
 * turn), and `press`, how hard it leans there, from 0 to 1 (down the page more than up it).
 */
export function handAlong(path: SVGPathElement) {
  const step = path.getTotalLength() / STEPS
  const points = Array.from({ length: STEPS + 1 }, (_, i) => path.getPointAtLength(i * step))
  const way = points.slice(1).map((p, i) => Math.atan2(p.y - points[i]!.y, p.x - points[i]!.x))
  const times = [0]
  way.forEach((angle, i) => {
    const bend = Math.abs(Math.atan2(Math.sin(angle - (way[i - 1] ?? angle)), Math.cos(angle - (way[i - 1] ?? angle))))
    times.push(times[i]! + Math.min(2.6, Math.cbrt(1 + 40 * bend)))
  })
  const whole = times[STEPS]!
  return {
    at(share: number) {
      const t = share * whole
      const i = Math.max(1, times.findIndex(time => time >= t))
      return (i - 1 + (t - times[i - 1]!) / (times[i]! - times[i - 1]!)) / STEPS
    },
    press: (along: number) => 0.18 + 0.82 * Math.max(0, Math.sin(way[Math.min(STEPS - 1, Math.floor(along * STEPS))]!)),
  }
}
