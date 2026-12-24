import type { CueDefinition } from '@anaarsonist/ruido'
import { defineTheme } from '@anaarsonist/ruido'
import { hall, reverb } from '@anaarsonist/ruido/effects'
import type { Material } from '@anaarsonist/ruido/layers'
import { air, click, knock, noise, struck, thud, tick, tone } from '@anaarsonist/ruido/layers'

// What is on the bench: paper, a pencil, brass, and the chime's two gongs. Everything pitched is in
// C major pentatonic, so any cue can land on top of the chime (E then C) or of a run of links.
const C5 = 523.25
const E5 = 659.25
const G5 = 783.99

// a soft bell: the note, a twin a hair off it that shimmers, its octave, two inharmonic partials
const GONG: Material = [[1, 1], [1.003, 0.5], [2, 0.23], [2.76, 0.07], [4.07, 0.02]]
const BRASS: Material = [[1, 1], [2.76, 0.24], [5.4, 0.06]]

const gong = (frequency: number, offset = 0, peak = 0.07) =>
  struck({ frequency, material: GONG, decay: 3.4, damping: 1.25, attack: 0.006, peak, hardness: 1100, contact: 0.02, offset })

// paper is never one smooth hiss: a few fibres let go as it moves, at uneven moments
const fibres = (offsets: number[], peak: number) =>
  offsets.map((offset, i) => tick([3100, 4700, 2300, 3900, 5600][i % 5]!, { q: 0.9, decay: 0.009 + (i % 3) * 0.004, peak: peak * (1 - (i % 4) * 0.18), offset, pan: i % 2 ? 0.25 : -0.25, from: 'normal' }))

// seconds from the push of the slide: useRepeater drops the drawn hammers at the same moments
const CHIME = { high: 0.3, low: 0.92 }

// The more often a cue is heard, the quieter its `gain`. Measure one with `renderToBuffer` and a
// `delay`: at zero the first attack is lost, and it reads 12 dB quieter than it plays.
const cues = {
  // --- the pencil ---
  trace: {
    gain: 0.36,
    retrigger: 'stack',
    minInterval: 0.03,
    vary: { level: 0.18 },
    layers: [
      struck({ frequency: C5, material: 'marimba', decay: 0.22, peak: 0.06, hardness: 0 }),
      tick(4800, { q: 0.8, decay: 0.004, peak: 0.05 }),
    ],
  },
  tap: {
    gain: 0.8,
    vary: { pitch: 0.012, level: 0.12 },
    layers: [
      tick(3400, { decay: 0.004, peak: 0.13, from: 'normal' }),
      struck({ frequency: G5, material: 'wood', decay: 0.08, peak: 0.1, hardness: 1700, contact: 0.06 }),
      knock(230, { decay: 0.032, peak: 0.18 }),
    ],
  },
  type: {
    gain: 0.7,
    minInterval: 0.03,
    vary: { pitch: 0.07, level: 0.22 },
    layers: [
      noise({ type: 'bandpass', frequency: 2700, q: 1.3, attack: 0.0008, decay: 0.006, peak: 0.16 }),
      noise({ color: 'pink', type: 'bandpass', frequency: 820, q: 2.8, attack: 0.001, decay: 0.018, peak: 0.5 }),
      knock(185, { decay: 0.026, peak: 0.16 }),
      thud(150, { decay: 0.045, peak: 0.5, from: 'strong' }),
    ],
  },

  // --- brass ---
  detent: {
    minInterval: 0.028,
    vary: { pitch: 0.02, level: 0.16 },
    layers: [
      tick(3600, { q: 3, decay: 0.005, peak: 0.2 }),
      knock(540, { decay: 0.013, peak: 0.13 }),
      struck({ frequency: C5 * 2, material: BRASS, decay: 0.14, peak: 0.035, hardness: 0, from: 'strong' }),
      knock(250, { decay: 0.03, peak: 0.09, from: 'strong' }),
    ],
  },
  select: {
    gain: 0.9,
    vary: { level: 0.08 },
    layers: [
      click(2500, { peak: 0.2 }),
      knock(360, { decay: 0.022, peak: 0.2 }),
      struck({ frequency: C5 * 2, material: BRASS, decay: 0.16, peak: 0.035, hardness: 0, from: 'normal' }),
    ],
  },
  toggle: {
    gain: 0.5,
    layers: [
      click(1500, { peak: 0.26 }),
      knock(240, { decay: 0.035, peak: 0.26 }),
      click(2600, { peak: 0.18, offset: 0.05 }),
      knock(380, { decay: 0.03, peak: 0.18, offset: 0.05 }),
      struck({ frequency: G5, material: BRASS, decay: 0.2, peak: 0.03, hardness: 0, offset: 0.05, from: 'normal' }),
    ],
  },
  success: {
    gain: 0.9,
    room: 1.8,
    retrigger: 'stack',
    layers: [
      knock(170, { decay: 0.05, peak: 0.2 }),
      struck({ frequency: C5 * 2, material: BRASS, decay: 0.55, peak: 0.055, hardness: 1800, contact: 0.04, offset: 0.03 }),
      struck({ frequency: E5 * 2, material: BRASS, decay: 0.6, peak: 0.05, hardness: 1800, contact: 0.03, offset: 0.1 }),
      struck({ frequency: G5 * 2, material: BRASS, decay: 0.8, peak: 0.042, hardness: 0, offset: 0.17 }),
    ],
  },

  // --- paper ---
  open: {
    gain: 1.1,
    room: 1.3,
    layers: [
      air(520, 2500, { attack: 0.05, decay: 0.2, peak: 0.16 }),
      fibres([0.02, 0.055, 0.1, 0.15], 0.06),
      struck({ frequency: G5, material: 'marimba', decay: 0.34, peak: 0.05, hardness: 0, offset: 0.08 }),
    ],
  },
  close: {
    layers: [
      air(2300, 480, { attack: 0.012, decay: 0.19, peak: 0.15 }),
      struck({ frequency: C5, material: 'marimba', decay: 0.22, peak: 0.055, hardness: 0, offset: 0.05 }),
      thud(210, { decay: 0.06, peak: 0.3, offset: 0.06 }),
    ],
  },
  rustle: {
    gain: 1.75,
    retrigger: 'stack',
    minInterval: 0.035,
    vary: { pitch: 0.28, level: 0.3, time: 0.35 },
    layers: [
      noise({ color: 'pink', type: 'bandpass', frequency: 2500, q: 0.9, attack: 0.004, decay: 0.045, peak: 0.2 }),
      tick(4400, { q: 0.8, decay: 0.007, peak: 0.07, offset: 0.012, from: 'normal' }),
    ],
  },
  lift: {
    gain: 1.7,
    room: 1.3,
    layers: [
      air(380, 1900, { attack: 0.1, decay: 0.26, peak: 0.17 }),
      fibres([0.01, 0.05, 0.075, 0.13, 0.19, 0.24], 0.09),
      thud(260, { decay: 0.03, peak: 0.18, from: 'normal' }),
    ],
  },
  lay: {
    gain: 0.55,
    room: 1.3,
    layers: [
      air(1700, 320, { attack: 0.14, decay: 0.24, peak: 0.16 }),
      fibres([0.06, 0.13, 0.2, 0.31, 0.35], 0.06),
      thud(170, { decay: 0.1, peak: 0.55, offset: 0.29 }),
      knock(88, { decay: 0.08, peak: 0.16, offset: 0.29 }),
    ],
  },
  turn: {
    gain: 1.2,
    room: 1.3,
    layers: [
      air(620, 2900, { attack: 0.07, decay: 0.13, peak: 0.14, pan: 0.3 }),
      air(2700, 620, { attack: 0.05, decay: 0.2, peak: 0.13, offset: 0.12, pan: -0.3 }),
      fibres([0.03, 0.09, 0.15, 0.22], 0.05),
      thud(190, { decay: 0.07, peak: 0.28, offset: 0.27 }),
    ],
  },

  // --- the mechanism ---
  chime: {
    gain: 0.7,
    effects: [hall({ decay: 1.9, tone: 3200, mix: 0.2 })],
    room: 0,
    layers: [
      click(1700, { peak: 0.12, from: 'normal' }),
      knock(210, { decay: 0.04, peak: 0.12, from: 'normal' }),
      gong(E5, CHIME.high),
      gong(C5, CHIME.low),
      // the governor, holding the train to its pace while the slide runs back
      Array.from({ length: 9 }, (_, i) => tick(i % 2 ? 2900 : 3500, { q: 3, decay: 0.004, peak: 0.035, offset: CHIME.high + 0.09 * (i + 1), from: 'normal' })),
    ],
  },
  gong: {
    gain: 0.7,
    effects: [hall({ decay: 1.9, tone: 3200, mix: 0.2 })],
    room: 0,
    minInterval: 0.2,
    layers: [gong(C5)],
  },
  // timed to the minute hand of the stopped watch: it creeps for 0.62s, strains until 0.92, falls back
  strain: {
    gain: 0.42,
    layers: [
      [0.146, 0.217, 0.28, 0.34, 0.4, 0.475, 0.55].map((offset, i) => [
        tick(2700 + i * 170, { q: 3, decay: 0.006, peak: 0.13 + i * 0.012, offset }),
        knock(430 + i * 22, { decay: 0.014, peak: 0.09, offset }),
      ]),
      tone({ frequency: 118, glideTo: 131, glideTime: 0.3, waveform: 'sawtooth', attack: 0.06, decay: 0.3, peak: 0.05, offset: 0.62, tremolo: { rate: 13, depth: 0.7 }, filter: { type: 'bandpass', frequency: 900, q: 2.5 } }),
      click(1300, { peak: 0.24, offset: 0.92 }),
      knock(130, { decay: 0.08, peak: 0.24, offset: 0.92 }),
      tone({ frequency: 196, attack: 0.002, decay: 0.75, peak: 0.05, offset: 0.92, vibrato: { rate: 8, depth: 70 } }),
    ],
  },
} satisfies Record<string, CueDefinition>

export type SoundName = keyof typeof cues

/** The site's own sounds, as a Ruido theme. */
export const atelier = defineTheme({
  name: 'atelier',
  // a small room, lined with paper
  space: reverb({ decay: 0.45, predelay: 0.008, damping: 0.7, tone: 3400, mix: 0.09 }),
  cues,
})
