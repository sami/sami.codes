import type { Sfx } from './lib.ts'
import { sound } from './save.ts'

let ctx: AudioContext | undefined
let last = 0

// Each note: pitch, when it starts, how long it lasts, how loud.
const NOTES: Record<Sfx, [OscillatorType, number[][]]> = {
  tap: ['sine', [[520, 0, 0.05, 0.1]]],
  move: ['triangle', [[300, 0, 0.07, 0.12]]],
  bounce: ['triangle', [[220, 0, 0.06, 0.14]]],
  pop: [
    'sine',
    [
      [640, 0, 0.05, 0.13],
      [880, 0.03, 0.06, 0.1],
    ],
  ],
  good: [
    'sine',
    [
      [660, 0, 0.09, 0.13],
      [990, 0.07, 0.14, 0.12],
    ],
  ],
  bad: [
    'triangle',
    [
      [190, 0, 0.12, 0.18],
      [140, 0.09, 0.18, 0.16],
    ],
  ],
  win: [
    'sine',
    [
      [523, 0, 0.14, 0.13],
      [659, 0.1, 0.14, 0.13],
      [784, 0.2, 0.14, 0.13],
      [1047, 0.3, 0.32, 0.14],
    ],
  ],
}

export function play(name: Sfx) {
  if (!sound.on || !navigator.userActivation?.hasBeenActive) return
  const now = performance.now()
  if (name === 'tap' && now - last < 30) return
  last = now
  try {
    ctx ??= new AudioContext()
    if (ctx.state === 'suspended') void ctx.resume()
    const [type, notes] = NOTES[name]
    for (const [pitch, wait, long, loud] of notes) {
      const osc = ctx.createOscillator()
      const vol = ctx.createGain()
      const t = ctx.currentTime + wait
      osc.type = type
      osc.frequency.value = pitch
      vol.gain.setValueAtTime(0, t)
      vol.gain.linearRampToValueAtTime(loud, t + 0.008)
      vol.gain.exponentialRampToValueAtTime(0.0001, t + long)
      osc.connect(vol).connect(ctx.destination)
      osc.start(t)
      osc.stop(t + long + 0.02)
    }
  } catch {}
}
