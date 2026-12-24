import type { CueDefinition } from '@anaarsonist/ruido'
import { buildChain, defineLayer, defineTheme } from '@anaarsonist/ruido'
import { hall, reverb } from '@anaarsonist/ruido/effects'
import type { Material } from '@anaarsonist/ruido/layers'
import { air, knock, noise, struck, thud, tick, tone } from '@anaarsonist/ruido/layers'

// What is on the bench: paper, card, a pencil, brass, and the chime's two gongs. Everything pitched is in
// C major pentatonic, so any cue can land on top of the chime (E then C) or of a run of links.
const C5 = 523.25
const E5 = 659.25
const G5 = 783.99

// a soft bell: the note, a twin a hair off it that shimmers, its octave, two inharmonic partials
const GONG: Material = [[1, 1], [1.003, 0.5], [2, 0.23], [2.76, 0.07], [4.07, 0.02]]
const BRASS: Material = [[1, 1], [2.76, 0.14], [5.4, 0.02]]
const FELT: Material = [[1, 1], [2, 0.06], [3.99, 0.1]] // a wooden bar under a felt mallet

const gong = (frequency: number, offset = 0, peak = 0.07) =>
  struck({ frequency, material: GONG, decay: 3.4, damping: 1.25, attack: 0.008, peak, hardness: 900, contact: 0.012, offset })
const brass = (frequency: number, peak: number, decay: number, offset = 0) =>
  struck({ frequency, material: BRASS, attack: 0.005, decay, peak, hardness: 0, offset })
const felt = (frequency: number, peak: number, decay: number, offset = 0) =>
  struck({ frequency, material: FELT, attack: 0.006, decay, peak, hardness: 0, offset })

// paper is never one smooth hiss: a few fibres let go as it moves, at uneven moments
const fibres = (offsets: number[], peak: number) =>
  offsets.map((offset, i) => tick([1900, 2700, 1500, 2300, 3100][i % 5]!, { q: 0.8, attack: 0.003, decay: 0.014 + (i % 3) * 0.006, peak: peak * (1 - (i % 4) * 0.18), offset, pan: i % 2 ? 0.25 : -0.25, from: 'normal' }))

// --- the sheet in hand: held for as long as it moves, as loud and as bright as it is fast ---
let hand: { context: BaseAudioContext, level: AudioParam, tone: AudioParam } | undefined
const FULL_SPEED = 4500 // px/s: the page let go from the middle of a laptop's screen

const sheet = defineLayer('sheet', {}, { attack: 0.02, sustain: 1, release: 0.25, peak: 1 }, (rc, env) => {
  const { context, time } = rc
  const chain = buildChain(rc, {}, env)
  const level = new GainNode(context, { gain: 0 })
  const tone = new BiquadFilterNode(context, { type: 'lowpass', frequency: 300, Q: 0.2 })
  const paper = new AudioBufferSourceNode(context, { buffer: rc.noise('pink'), loop: true })
  // its grain: the same noise slowed to a flutter, so it brushes rather than hisses
  const flutter = new AudioBufferSourceNode(context, { buffer: rc.noise('pink'), loop: true, playbackRate: 0.02 })
  const depth = new GainNode(context, { gain: 1.4 })
  const grain = new GainNode(context, { gain: 1 })
  flutter.connect(new BiquadFilterNode(context, { type: 'lowpass', frequency: 24 })).connect(depth).connect(grain.gain)
  paper.connect(new BiquadFilterNode(context, { type: 'highpass', frequency: 180, Q: 0.3 })).connect(tone).connect(grain).connect(level).connect(chain.input)
  paper.start(time, rc.random() * 2)
  flutter.start(time, rc.random() * 2)
  hand = { context, level: level.gain, tone: tone.frequency }
  return chain.voice([paper, flutter])
})

/** Tell the sheet in hand how fast it is moving, in px/s. It falls quiet by itself when no one does. */
export function moveSheet(speed: number) {
  if (!hand) return
  const { context, level, tone } = hand
  const now = context.currentTime
  const s = Math.min(1, speed / FULL_SPEED)
  level.cancelScheduledValues(now)
  tone.cancelScheduledValues(now)
  level.setTargetAtTime(s ** 0.9, now, 0.022)
  tone.setTargetAtTime(420 + 1900 * s ** 0.7, now, 0.03)
  level.setTargetAtTime(0, now + 0.05, 0.05)
}

// seconds from the push of the slide: useRepeater drops the drawn hammers at the same moments
const CHIME = { high: 0.3, low: 0.92 }

// No attack is shorter than 2ms and little is left above 3kHz: that is where a small sound turns into
// a click. The more often a cue is heard, the quieter its `gain`. Measure one with `renderToBuffer`
// and a `delay`: at zero the first attack is lost, and it reads 12 dB quieter than it plays.
const cues = {
  // --- the pencil ---
  trace: {
    gain: 0.31,
    retrigger: 'stack',
    minInterval: 0.03,
    vary: { level: 0.1 },
    room: 1.6,
    layers: [felt(C5, 0.06, 0.34)],
  },
  tap: {
    vary: { pitch: 0.012, level: 0.08 },
    layers: [
      tick(2100, { attack: 0.002, decay: 0.007, peak: 0.07, from: 'normal' }),
      felt(C5, 0.05, 0.1),
      knock(215, { attack: 0.003, decay: 0.04, peak: 0.15 }),
    ],
  },
  type: {
    minInterval: 0.03,
    vary: { pitch: 0.05, level: 0.14 },
    layers: [
      noise({ type: 'bandpass', frequency: 1700, q: 1, attack: 0.002, decay: 0.009, peak: 0.08 }),
      noise({ color: 'pink', type: 'bandpass', frequency: 640, q: 2, attack: 0.0025, decay: 0.022, peak: 0.36 }),
      knock(170, { attack: 0.003, decay: 0.03, peak: 0.1 }),
      thud(150, { attack: 0.004, decay: 0.05, peak: 0.4, from: 'strong' }),
    ],
  },

  // --- brass ---
  detent: {
    minInterval: 0.028,
    vary: { pitch: 0.015, level: 0.1 },
    layers: [
      tick(2300, { q: 2, attack: 0.002, decay: 0.007, peak: 0.12 }),
      knock(440, { attack: 0.002, decay: 0.018, peak: 0.1 }),
      struck({ frequency: C5 * 2, material: BRASS, attack: 0.005, decay: 0.24, peak: 0.026, hardness: 0, from: 'strong' }),
      knock(230, { attack: 0.003, decay: 0.035, peak: 0.08, from: 'strong' }),
    ],
  },
  select: {
    vary: { level: 0.06 },
    layers: [
      tick(1900, { q: 1.8, attack: 0.002, decay: 0.008, peak: 0.12 }),
      knock(320, { attack: 0.003, decay: 0.028, peak: 0.13 }),
      brass(C5 * 2, 0.026, 0.26),
    ],
  },
  toggle: {
    gain: 0.75,
    layers: [
      tick(1400, { q: 1.8, attack: 0.002, decay: 0.01, peak: 0.12 }),
      knock(215, { attack: 0.003, decay: 0.042, peak: 0.13 }),
      tick(1900, { q: 1.8, attack: 0.002, decay: 0.008, peak: 0.08, offset: 0.06 }),
      knock(320, { attack: 0.003, decay: 0.036, peak: 0.1, offset: 0.06 }),
      felt(G5, 0.03, 0.26, 0.06),
    ],
  },
  success: {
    room: 2.2,
    retrigger: 'stack',
    layers: [
      knock(170, { attack: 0.004, decay: 0.05, peak: 0.1 }),
      brass(C5 * 2, 0.046, 0.7, 0.03),
      brass(E5 * 2, 0.042, 0.8, 0.11),
      brass(G5 * 2, 0.034, 1.1, 0.19),
    ],
  },

  // --- paper ---
  open: {
    room: 1.6,
    layers: [
      air(420, 1700, { attack: 0.08, decay: 0.24, peak: 0.15, q: 0.8 }),
      fibres([0.04, 0.09, 0.15], 0.03),
      felt(G5, 0.05, 0.45, 0.09),
    ],
  },
  close: {
    gain: 0.85,
    room: 1.6,
    layers: [
      air(1500, 380, { attack: 0.035, decay: 0.22, peak: 0.14, q: 0.8 }),
      felt(C5, 0.05, 0.36, 0.07),
      thud(190, { attack: 0.01, decay: 0.09, peak: 0.24, offset: 0.08 }),
    ],
  },
  sheet: {
    gain: 0.16,
    room: 1.6,
    minInterval: 0,
    layers: [sheet],
  },
  // the corner turning up under the pointer
  rustle: {
    retrigger: 'stack',
    vary: { pitch: 0.14, level: 0.15, time: 0.2 },
    layers: [
      noise({ color: 'pink', type: 'bandpass', frequency: 1100, q: 0.7, attack: 0.025, decay: 0.11, peak: 0.18 }),
      fibres([0.02, 0.06], 0.012),
    ],
  },
  lift: {
    room: 1.6,
    layers: [
      thud(230, { attack: 0.008, decay: 0.05, peak: 0.2 }),
      fibres([0.01, 0.045, 0.1], 0.05),
    ],
  },
  // the sheet touching down: a cushion of air pressed out from under it, and its weight
  lay: {
    gain: 0.5,
    room: 1.8,
    layers: [
      thud(260, { attack: 0.014, decay: 0.17, peak: 0.24 }),
      tone({ frequency: 104, glideTo: 78, glideTime: 0.09, attack: 0.012, decay: 0.18, peak: 0.2 }),
      air(950, 300, { attack: 0.02, decay: 0.2, peak: 0.09, q: 0.6 }),
      fibres([0.05, 0.12], 0.02),
    ],
  },
  turn: {
    room: 1.8,
    layers: [
      air(480, 1900, { attack: 0.1, decay: 0.16, peak: 0.15, q: 0.7, pan: 0.3 }),
      air(1700, 420, { attack: 0.09, decay: 0.26, peak: 0.13, q: 0.7, offset: 0.12, pan: -0.3 }),
      fibres([0.06, 0.13, 0.21], 0.025),
      thud(190, { attack: 0.014, decay: 0.12, peak: 0.2, offset: 0.3 }),
    ],
  },

  // --- card ---
  // one card let go in the drawer; strong, it is drawn across the stage and set down
  card: {
    retrigger: 'stack',
    minInterval: 0.045,
    vary: { level: 0.12, time: 0.1 },
    layers: [
      noise({ color: 'pink', type: 'bandpass', frequency: 1150, q: 0.7, attack: 0.005, decay: 0.026, peak: 0.16 }),
      knock(250, { attack: 0.004, decay: 0.03, peak: 0.05 }),
      felt(C5, 0.02, 0.18),
      air(520, 1500, { attack: 0.03, decay: 0.12, peak: 0.24, q: 0.7, from: 'strong' }),
      thud(200, { attack: 0.01, decay: 0.07, peak: 0.24, offset: 0.1, from: 'strong' }),
    ],
  },

  // --- the mechanism ---
  chime: {
    gain: 0.7,
    effects: [hall({ decay: 2.2, tone: 2800, mix: 0.22 })],
    room: 0,
    layers: [
      tick(1500, { q: 1.8, attack: 0.002, decay: 0.01, peak: 0.08, from: 'normal' }),
      knock(205, { attack: 0.003, decay: 0.045, peak: 0.1, from: 'normal' }),
      gong(E5, CHIME.high),
      gong(C5, CHIME.low),
      // the governor, holding the train to its pace while the slide runs back
      Array.from({ length: 9 }, (_, i) => tick(i % 2 ? 1900 : 2300, { q: 2, attack: 0.002, decay: 0.007, peak: 0.02, offset: CHIME.high + 0.09 * (i + 1), from: 'normal' })),
    ],
  },
  gong: {
    gain: 0.7,
    effects: [hall({ decay: 2.2, tone: 2800, mix: 0.22 })],
    room: 0,
    minInterval: 0.2,
    layers: [gong(C5)],
  },
  // timed to the minute hand of the stopped watch: it creeps for 0.62s, strains until 0.92, falls back
  strain: {
    gain: 0.72,
    layers: [
      [0.146, 0.217, 0.28, 0.34, 0.4, 0.475, 0.55].map((offset, i) => [
        tick(1800 + i * 90, { q: 2, attack: 0.002, decay: 0.008, peak: 0.05 + i * 0.005, offset }),
        knock(400 + i * 20, { attack: 0.002, decay: 0.018, peak: 0.04, offset }),
      ]),
      tone({ frequency: 118, glideTo: 131, glideTime: 0.3, waveform: 'triangle', attack: 0.08, decay: 0.26, peak: 0.05, offset: 0.62, tremolo: { rate: 13, depth: 0.5 } }),
      tick(1200, { q: 1.5, attack: 0.002, decay: 0.012, peak: 0.1, offset: 0.92 }),
      knock(130, { attack: 0.004, decay: 0.09, peak: 0.12, offset: 0.92 }),
      tone({ frequency: 196, attack: 0.008, decay: 0.8, peak: 0.03, offset: 0.92, vibrato: { rate: 7, depth: 45 } }),
    ],
  },
} satisfies Record<string, CueDefinition>

export type SoundName = keyof typeof cues

/** The site's own sounds, as a Ruido theme. */
export const atelier = defineTheme({
  name: 'atelier',
  // a small room, lined with paper
  space: reverb({ decay: 0.6, predelay: 0.012, damping: 0.75, tone: 2600, mix: 0.11 }),
  cues,
})
