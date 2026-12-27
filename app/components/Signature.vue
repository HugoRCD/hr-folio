<script setup lang="ts">
import { penEase as ease } from '~/utils/motion'
import { seenSinceLoad } from '~/utils/once'
// Signed once, at the end. The ink is revealed by a pen that follows the centreline of each
// letter in writing order, so it reads as written rather than wiped in.
import { signatureDuration, signatureOrigin, signatureOutline, signaturePen, signatureViewBox } from '~/utils/signature'

const { size = 64, pace = 1.7, manual = false, align = 'start' } = defineProps<{
  /** em size of the script, in px */
  size?: number
  /** seconds the whole signature takes to write */
  pace?: number
  /** wait for write() instead of starting when scrolled into view */
  manual?: boolean
  /** which edge of the column the ink sits on */
  align?: 'start' | 'end'
}>()
const emit = defineEmits<{ done: [] }>()

const uid = 'signature' // one signature per page; useId() drifted between server and client here
const root = useTemplateRef<SVGSVGElement>('root')
const state = ref<'idle' | 'waiting' | 'writing' | 'done'>('idle')

const STEP = 1 / 120 // s: the pen is followed this finely on any screen, or a slower one would miss some of its strokes

const scale = pace / signatureDuration
const strokes = signaturePen.map(p => ({ ...p, t: p.t * scale, dur: p.dur * scale }))
// pen-down groups, to ease each one in and out like a hand starting and lifting
const groups = new Map<number, { from: number, to: number }>()
for (const s of strokes) {
  const g = groups.get(s.stroke)
  const end = s.t + s.dur
  if (!g) groups.set(s.stroke, { from: s.t, to: end })
  else g.to = Math.max(g.to, end)
}

const width = `${(signatureOrigin.width / 1000) * size}px`
const height = `${(signatureOrigin.height / 1000) * size}px`
// the viewBox is padded around the swashes; pull it back so the ink sits on the column edge
const INK_MARGIN = 48 // units of padding the generator leaves around the ink
const inset = `${(INK_MARGIN / 1000) * size}px`

let raf = 0
let cap: ReturnType<typeof setTimeout> | undefined
onBeforeUnmount(() => {
  cancelAnimationFrame(raf)
  clearTimeout(cap)
})

function write() {
  const svg = root.value
  if (!svg) return
  const pens = [...svg.querySelectorAll<SVGPathElement>('[data-pen]')]
  state.value = 'writing'
  const drawn = pens.map(() => 0)
  const lengths = pens.map(el => el.getTotalLength() * size / 1000)
  const hands = pens.map(handAlong)
  const { left, width: across } = svg.getBoundingClientRect()
  const pan = ((left + across / 2) / innerWidth - 0.5) * 0.8
  const start = performance.now()
  let at = 0
  let leaning = false
  const follow = (t: number) => {
    let ink = 0
    let weight = 0
    pens.forEach((_, i) => {
      const s = strokes[i]!
      const g = groups.get(s.stroke)!
      // time warped within the pen-down, then mapped back onto this segment
      const gt = g.from + ease(Math.min(1, Math.max(0, (t - g.from) / (g.to - g.from)))) * (g.to - g.from)
      const share = Math.min(1, Math.max(0, (gt - s.t) / s.dur))
      const f = share === 1 ? 1 : hands[i]!.at(share)
      const more = Math.max(0, f - drawn[i]!) * lengths[i]!
      ink += more
      weight += more * hands[i]!.press(f)
      drawn[i] = f
    })
    if (!ink) return
    const speed = ink / STEP
    const press = weight / ink
    // each stroke down the page is leaned into, and the desk answers
    if (!leaning && press > 0.6) playSound('touch', { pan, volume: 0.4 + 0.6 * Math.min(1, speed / 600) })
    leaning = press > (leaning ? 0.35 : 0.6)
    return { ink, weight }
  }
  const frame = (now: number) => {
    const t = Math.min(pace + 0.05, (now - start) / 1000)
    const from = at
    let ink = 0
    let weight = 0
    while (at + STEP <= t) {
      const moved = follow(at += STEP)
      ink += moved?.ink ?? 0
      weight += moved?.weight ?? 0
    }
    if (ink) moveHand('nib', ink / (at - from), { pan, volume: weight / ink })
    pens.forEach((el, i) => {
      el.style.strokeDashoffset = String(1 - drawn[i]!)
    })
    if (t < pace + 0.05) {
      raf = requestAnimationFrame(frame)
    } else {
      state.value = 'done'
      cap = setTimeout(playSound, 260, 'cap')
      seenSinceLoad('signed', true)
      emit('done')
    }
  }
  raf = requestAnimationFrame(frame)
}

defineExpose({ write })

onMounted(() => {
  const svg = root.value
  // written once per load: on the pages visited after that, the name is simply there
  if (!svg || matchMedia('(prefers-reduced-motion: reduce)').matches || seenSinceLoad('signed')) {
    state.value = 'done'
    return
  }
  state.value = 'waiting'
  if (manual) return
  const io = new IntersectionObserver(([entry]) => {
    if (!entry?.isIntersecting) return
    io.disconnect()
    write()
  }, { threshold: 0.7 })
  io.observe(svg)
})
</script>

<template>
  <svg
    ref="root"
    data-signature
    :data-state="state"
    class="signature block select-none overflow-visible"
    :viewBox="signatureViewBox"
    :style="align === 'end' ? { width, height, marginLeft: 'auto', marginRight: `-${inset}` } : { width, height, marginLeft: `-${inset}` }"
    role="img"
    aria-label="Hugo"
  >
    <defs>
      <mask
        :id="`${uid}-pen`"
        maskUnits="userSpaceOnUse"
        :x="signatureOrigin.x"
        :y="signatureOrigin.y"
        :width="signatureOrigin.width"
        :height="signatureOrigin.height"
      >
        <path
          v-for="(p, i) in strokes"
          :key="i"
          data-pen
          :d="p.d"
          pathLength="1"
          fill="none"
          stroke="white"
          :stroke-width="p.w"
          stroke-linecap="round"
          stroke-linejoin="round"
          stroke-dasharray="1 1"
          stroke-dashoffset="1"
        />
      </mask>
    </defs>
    <!-- the mask lives on the group: on the path it would inherit the y-flip -->
    <g :mask="state === 'waiting' || state === 'writing' ? `url(#${uid}-pen)` : undefined">
      <path :d="signatureOutline" transform="scale(1 -1)" fill="currentColor" />
    </g>
  </svg>
</template>

<style scoped>
.signature {
  color: #901112;
}
html.dark .signature {
  color: var(--ui-primary);
}
</style>
