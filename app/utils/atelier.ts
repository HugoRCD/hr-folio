import type { CueDefinition } from '@anaarsonist/ruido'
import { buildChain, defineLayer, defineTheme } from '@anaarsonist/ruido'
import { hall, reverb } from '@anaarsonist/ruido/effects'
import type { Material } from '@anaarsonist/ruido/layers'
import { air, knock, noise, struck, thud, tick, tone } from '@anaarsonist/ruido/layers'

// What is on the bench: paper, card, a pencil and its eraser, a pen, a rubber stamp, brass, and the chime's two gongs. Everything pitched is in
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

// a tooth: the click rides up it, then drops into the next gap
const tooth = (peak: number, { at = 0, pitch = 1 } = {}) => [
  tick(3300 * pitch, { q: 1.6, attack: 0.001, decay: 0.004, peak: peak * 0.55, offset: at }),
  tick(2400 * pitch, { q: 1.8, attack: 0.001, decay: 0.006, peak, offset: at + 0.013 }),
  knock(480 * pitch, { attack: 0.0015, decay: 0.016, peak: peak * 0.8, offset: at + 0.013 }),
]

// --- the movement held to the ear: what a lever escapement does on each of its six beats a second ---
// The balance frees the fork, the wheel pushes it across, and a tooth drops on the other stone. The
// first and the last are as far apart as the balance takes to cross its lift angle, 52°, at the
// 220° swing it is drawn with: 12.6ms.
const BEAT = 1 / 6
const DROP = (2 * Math.asin(26 / 220)) / (Math.PI * 2 * 3)
const LOOP = 2 // seconds: twelve beats, no two quite alike

let recorded: AudioBuffer | undefined
function escapement(context: BaseAudioContext, random: () => number) {
  if (recorded?.sampleRate === context.sampleRate) return recorded
  const rate = context.sampleRate
  recorded = context.createBuffer(1, rate * LOOP, rate)
  const out = recorded.getChannelData(0)
  // steel on ruby: a few short rings, [Hz, seconds to die]
  const strike = (at: number, level: number, rings: [number, number][]) => {
    const start = Math.round(at * rate)
    for (const [frequency, decay] of rings) {
      const phase = random() * Math.PI * 2
      for (let i = 0; i < decay * 7 * rate; i++) {
        const t = i / rate
        out[(start + i) % out.length]! += level * (1 - Math.exp(-t / 0.0003)) * Math.exp(-t / decay) * Math.sin(Math.PI * 2 * frequency * t + phase)
      }
    }
  }
  for (let beat = 0; beat < LOOP / BEAT; beat++) {
    const at = beat * BEAT
    const force = 0.9 + random() * 0.2
    const k = beat % 2 ? 0.93 : 1 // the two stones never sound the same: tick, tock
    strike(at, 0.4 * force, [[3900 * k, 0.0012], [6100 * k, 0.0009]])
    strike(at + DROP * 0.35, 0.25 * force, [[2600 * k, 0.0015], [5200 * k, 0.001]])
    strike(at + DROP, force * k, [[780 * k, 0.008], [1250 * k, 0.006], [1900 * k, 0.004], [2900 * k, 0.003], [4600 * k, 0.002]])
  }
  return recorded
}

const watch = defineLayer('watch', {}, { attack: 0.18, sustain: 1, release: 0.22, peak: 1 }, (rc, env) => {
  const { context, time } = rc
  const chain = buildChain(rc, {}, env)
  const beats = new AudioBufferSourceNode(context, { buffer: escapement(context, () => rc.random()), loop: true })
  beats.connect(new BiquadFilterNode(context, { type: 'lowpass', frequency: 2400, Q: 0.3 })).connect(chain.input) // through the case back
  // in step with the drawn balance, which beats on the clock, once the speakers' own delay is counted
  const heardAt = Date.now() / 1000 + time - context.currentTime + ((context as AudioContext).outputLatency || 0)
  beats.start(time, heardAt % LOOP)
  return chain.voice([beats])
})

// --- what the hand moves: held for as long as it moves, as loud and as bright as it is fast -------
// `full`: the px/s it is loudest at. `grain`: how fast the paper's tooth goes by, still and at speed.
const TOOLS = {
  sheet: { full: 4500, curve: 0.8, color: 'pink', floor: 140, tone: [480, 1100], grain: [0.02, 0], tooth: 9, depth: 1.2 },
  // soft graphite: any brighter or rougher and it is foil, not paper
  pencil: { full: 1400, curve: 0.85, color: 'pink', floor: 420, tone: [700, 1000], grain: [0.12, 0.2], tooth: 32, depth: 0.8, desk: 290 },
  eraser: { full: 900, curve: 0.5, color: 'pink', floor: 260, tone: [700, 700], grain: [0.05, 0.08], tooth: 60, depth: 1.2, desk: 190, strokes: 6.5 },
  nib: { full: 700, curve: 0.9, color: 'pink', floor: 900, tone: [1700, 2300], grain: [0.2, 0.3], tooth: 45, depth: 1 },
  finger: { full: 3600, curve: 0.7, color: 'pink', floor: 220, tone: [500, 900], grain: [0.04, 0.05], tooth: 40, depth: 0.9, desk: 160 },
} satisfies Record<string, {
  full: number, curve: number, color: 'white' | 'pink', floor: number, tone: [number, number]
  grain: [number, number], tooth: number, depth: number
  /** Hz: the desk under the paper, which answers */
  desk?: number
  /** back and forth, this many times a second */
  strokes?: number
}>
export type Tool = keyof typeof TOOLS

const inHand: Partial<Record<Tool, { context: BaseAudioContext, level: AudioParam, tone: AudioParam, grain: AudioParam, side: AudioParam }>> = {}

const tool = (name: Tool) => defineLayer(name, {}, { attack: 0.02, sustain: 1, release: 0.25, peak: 1 }, (rc, env) => {
  const { context, time } = rc
  const { color, floor, tooth, depth: rough, grain: [still], desk, strokes }: typeof TOOLS[Tool] & { desk?: number, strokes?: number } = TOOLS[name]
  const chain = buildChain(rc, {}, env)
  const level = new GainNode(context, { gain: 0 })
  const side = new StereoPannerNode(context)
  const tone = new BiquadFilterNode(context, { type: 'lowpass', frequency: 300, Q: 0.2 })
  const paper = new AudioBufferSourceNode(context, { buffer: rc.noise(color), loop: true })
  // its grain: the same noise slowed to a flutter, so it brushes rather than hisses
  const flutter = new AudioBufferSourceNode(context, { buffer: rc.noise('pink'), loop: true, playbackRate: still })
  const depth = new GainNode(context, { gain: rough })
  const grain = new GainNode(context, { gain: 1 })
  flutter.connect(new BiquadFilterNode(context, { type: 'lowpass', frequency: tooth })).connect(depth).connect(grain.gain)
  paper.connect(new BiquadFilterNode(context, { type: 'highpass', frequency: floor, Q: 0.3 })).connect(tone).connect(grain)
  if (desk) paper.connect(new BiquadFilterNode(context, { type: 'bandpass', frequency: desk, Q: 1.4 })).connect(new GainNode(context, { gain: 0.5 })).connect(grain)
  grain.connect(level).connect(side).connect(chain.input)
  const sources: AudioScheduledSourceNode[] = [paper, flutter]
  paper.start(time, rc.random() * 2)
  flutter.start(time, rc.random() * 2)
  if (strokes) {
    const back = new OscillatorNode(context, { frequency: strokes })
    back.connect(new GainNode(context, { gain: 0.6 })).connect(grain.gain)
    back.start(time)
    sources.push(back)
  }
  inHand[name] = { context, level: level.gain, tone: tone.frequency, grain: flutter.playbackRate, side: side.pan }
  return chain.voice(sources)
})

/** Tell the tool in hand how fast it is moving, in px/s, and where. It falls quiet by itself when no one does. */
export function moveTool(name: Tool, speed: number, { pan = 0, volume = 1 } = {}) {
  const hand = inHand[name]
  if (!hand) return
  const { full, curve, tone: [dull, bright], grain: [still, quick] } = TOOLS[name]
  const { context, level, tone, grain, side } = hand
  const now = context.currentTime
  const s = Math.min(1, speed / full)
  level.cancelScheduledValues(now)
  tone.cancelScheduledValues(now)
  level.setTargetAtTime(volume * s ** curve, now, 0.022)
  tone.setTargetAtTime(dull + bright * s ** 0.7, now, 0.03)
  grain.setTargetAtTime(still + quick * s, now, 0.03)
  side.setTargetAtTime(pan, now, 0.03)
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
  // a letter written: a stroke or two of graphite
  type: {
    minInterval: 0.035,
    vary: { pitch: 0.12, level: 0.2, time: 0.25 },
    layers: [
      noise({ type: 'bandpass', frequency: 1850, q: 0.8, attack: 0.008, decay: 0.03, peak: 0.08 }),
      noise({ type: 'bandpass', frequency: 1450, q: 0.8, attack: 0.01, decay: 0.038, peak: 0.09, offset: 0.05 }),
      noise({ color: 'pink', type: 'bandpass', frequency: 420, q: 1.4, attack: 0.004, decay: 0.03, peak: 0.2 }),
      knock(190, { attack: 0.003, decay: 0.022, peak: 0.07 }),
    ],
  },
  // and one taken back
  rubout: {
    gain: 1.6,
    minInterval: 0.05,
    vary: { pitch: 0.1, level: 0.15, time: 0.15 },
    layers: [
      noise({ color: 'pink', type: 'bandpass', frequency: 780, q: 0.7, attack: 0.018, decay: 0.04, peak: 0.2 }),
      noise({ color: 'pink', type: 'bandpass', frequency: 980, q: 0.7, attack: 0.018, decay: 0.045, peak: 0.16, offset: 0.075 }),
    ],
  },
  pencil: { gain: 0.05, room: 1.2, minInterval: 0, layers: [tool('pencil')] },
  eraser: { gain: 0.07, room: 1.2, minInterval: 0, layers: [tool('eraser')] },
  nib: { gain: 0.11, room: 1.2, minInterval: 0, layers: [tool('nib')] },
  finger: { gain: 0.13, room: 1.2, minInterval: 0, layers: [tool('finger')] },
  // the crumbs, swept off with the side of the hand
  dust: {
    gain: 2.2,
    layers: [
      air(1300, 560, { attack: 0.05, decay: 0.11, peak: 0.12, q: 0.6, pan: -0.15 }),
      air(1500, 620, { attack: 0.05, decay: 0.15, peak: 0.1, q: 0.6, offset: 0.19, pan: 0.2 }),
    ],
  },
  // the point leaning into a stroke: writing is heard on the desk under the sheet more than on the sheet
  touch: {
    gain: 0.27,
    retrigger: 'stack',
    minInterval: 0.06,
    vary: { pitch: 0.16, level: 0.3, time: 0.2 },
    layers: [
      thud(330, { attack: 0.005, decay: 0.05, peak: 0.3 }),
      knock(165, { attack: 0.005, decay: 0.035, peak: 0.12 }),
      noise({ color: 'pink', type: 'bandpass', frequency: 1300, q: 0.6, attack: 0.007, decay: 0.03, peak: 0.07 }),
    ],
  },
  // the cap back on the pen
  cap: {
    gain: 0.2,
    layers: [
      knock(360, { attack: 0.002, decay: 0.02, peak: 0.08 }),
      tick(2600, { q: 2, attack: 0.001, decay: 0.005, peak: 0.1, offset: 0.034 }),
      knock(590, { attack: 0.0015, decay: 0.024, peak: 0.13, offset: 0.034 }),
    ],
  },

  // --- brass ---
  detent: {
    minInterval: 0.028,
    vary: { pitch: 0.015, level: 0.1 },
    layers: [
      tooth(0.12),
      struck({ frequency: C5 * 2, material: BRASS, attack: 0.005, decay: 0.24, peak: 0.02, hardness: 0, offset: 0.013, from: 'strong' }),
      knock(230, { attack: 0.003, decay: 0.03, peak: 0.05, offset: 0.013, from: 'strong' }),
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
      tick(1900, { q: 1.8, attack: 0.002, decay: 0.008, peak: 0.08, offset: 0.03 }),
      knock(320, { attack: 0.003, decay: 0.036, peak: 0.1, offset: 0.03 }),
      felt(G5, 0.03, 0.26, 0.03),
    ],
  },
  // a rubber stamp: down on the paper, and off the ink
  success: {
    room: 1.8,
    retrigger: 'stack',
    layers: [
      thud(190, { attack: 0.003, decay: 0.07, peak: 0.2 }),
      knock(185, { attack: 0.003, decay: 0.05, peak: 0.1 }),
      knock(430, { attack: 0.002, decay: 0.026, peak: 0.1 }),
      noise({ color: 'pink', type: 'bandpass', frequency: 950, q: 0.7, attack: 0.003, decay: 0.03, peak: 0.22 }),
      noise({ color: 'pink', type: 'bandpass', frequency: 1900, q: 0.8, attack: 0.008, decay: 0.022, peak: 0.07, offset: 0.14 }),
      felt(G5, 0.022, 0.34, 0.14),
    ],
  },

  // --- paper ---
  open: {
    room: 1.6,
    layers: [
      air(420, 1700, { attack: 0.08, decay: 0.24, peak: 0.15, q: 0.8 }),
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
    layers: [tool('sheet')],
  },
  // the corner turning up under the pointer
  rustle: {
    gain: 0.2,
    retrigger: 'stack',
    vary: { pitch: 0.14, level: 0.15, time: 0.2 },
    layers: [air(700, 1300, { attack: 0.05, decay: 0.12, peak: 0.16, q: 0.5 })],
  },
  // taken between two fingers: it only gives a little, the sheet is heard once it moves
  lift: {
    gain: 0.2,
    room: 1.2,
    layers: [air(1100, 620, { attack: 0.03, decay: 0.1, peak: 0.16, q: 0.5 })],
  },
  // the sheet touching down: a cushion of air pressed out from under it, and its weight
  lay: {
    gain: 0.15,
    room: 1.8,
    layers: [
      thud(260, { attack: 0.014, decay: 0.17, peak: 0.24 }),
      tone({ frequency: 104, glideTo: 78, glideTime: 0.09, attack: 0.012, decay: 0.18, peak: 0.2 }),
      air(950, 300, { attack: 0.02, decay: 0.2, peak: 0.09, q: 0.6 }),
    ],
  },
  turn: {
    room: 1.8,
    layers: [
      air(480, 1900, { attack: 0.1, decay: 0.16, peak: 0.15, q: 0.7, pan: 0.3 }),
      air(1700, 420, { attack: 0.09, decay: 0.26, peak: 0.13, q: 0.7, offset: 0.12, pan: -0.3 }),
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
      noise({ color: 'pink', type: 'bandpass', frequency: 2000, q: 0.8, attack: 0.004, decay: 0.018, peak: 0.12 }),
      noise({ color: 'pink', type: 'bandpass', frequency: 1050, q: 0.8, attack: 0.005, decay: 0.028, peak: 0.13, offset: 0.012 }),
      knock(250, { attack: 0.004, decay: 0.03, peak: 0.05 }),
      felt(C5, 0.02, 0.18),
      air(520, 1500, { attack: 0.03, decay: 0.12, peak: 0.24, q: 0.7, from: 'strong' }),
      thud(200, { attack: 0.01, decay: 0.07, peak: 0.24, offset: 0.1, from: 'strong' }),
    ],
  },

  // --- the mechanism ---
  // held for as long as someone listens to it
  watch: {
    gain: 0.02,
    room: 0.8,
    layers: [watch],
  },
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
      Array.from({ length: 9 }, (_, i) => tick(i % 2 ? 2400 : 2800, { q: 2, attack: 0.001, decay: 0.005, peak: 0.02, offset: CHIME.high + 0.09 * (i + 1), from: 'normal' })),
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
      [0.146, 0.217, 0.28, 0.34, 0.4, 0.475, 0.55].map((at, i) => tooth(0.05 + i * 0.005, { at, pitch: 0.8 + i * 0.04 })),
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
