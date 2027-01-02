import {
  type Api,
  type G,
  type Pt,
  clamp,
  disc,
  fit,
  int,
  pick,
  rampInt,
  rng,
  rr,
  shuffle,
  starsFor,
  txt,
} from '../lib.ts'

const PLUS = [
  [0, 0],
  [1, 0],
  [-1, 0],
  [0, 1],
  [0, -1],
]
const CROSS = [
  [0, 0],
  [1, 1],
  [-1, -1],
  [1, -1],
  [-1, 1],
]
const BAR = [
  [0, 0],
  [1, 0],
  [-1, 0],
]
const KNIGHT = [
  [0, 0],
  [1, 0],
  [-1, 0],
  [0, 1],
  [0, -1],
  [2, 0],
  [-2, 0],
]

export default function create(level: number, api: Api) {
  const r = rng(level * 977 + 3)
  const n = level < 12 ? 3 : level < 35 ? 4 : level < 70 ? 5 : 6
  // New patterns turn up as you go, and plain levels stay in the mix.
  const shape =
    level < 20 || level % 3 === 0
      ? PLUS
      : level < 45
        ? pick(r, [CROSS, PLUS, BAR])
        : pick(r, [CROSS, KNIGHT, PLUS, CROSS])
  const on: boolean[] = new Array(n * n).fill(false)
  const glow: number[] = new Array(n * n).fill(0)
  const hit = (i: number) =>
    shape.flatMap(([dx, dy]) => {
      const c = (i % n) + dx
      const q = Math.floor(i / n) + dy
      return c < 0 || q < 0 || c >= n || q >= n ? [] : [q * n + c]
    })
  const flip = (i: number) => hit(i).forEach((j) => (on[j] = !on[j]))
  const par = clamp(rampInt(level, 2, 13) + int(r, -1, 1), 2, n * n - 2)
  let answer: number[] = []
  while (!on.some(Boolean)) {
    on.fill(false)
    answer = shuffle(
      r,
      on.map((_, i) => i)
    ).slice(0, par)
    answer.forEach(flip)
  }
  let taps = 0
  let done = false
  const L = fit(n, n, 20, 14, 360, 380, 110)
  const status = () => api.hud(`Taps ${taps}`, `Par ${par}`)
  status()

  return {
    answer,
    tap(i: number) {
      if (i < 0 || done) return
      flip(i)
      taps++
      api.sfx('tap')
      status()
      api.say(`${on.filter(Boolean).length} lights on`)
      if (!on.some(Boolean)) {
        done = true
        api.win(starsFor(taps, par))
      }
    },
    update(dt: number) {
      on.forEach(
        (v, i) => (glow[i] += ((v ? 1 : 0) - glow[i]) * Math.min(1, dt * 14))
      )
    },
    save: () => ({ on, taps }),
    load(s: any) {
      s.on.forEach((v: boolean, i: number) => (on[i] = v))
      taps = s.taps
      status()
    },
    draw(g: G) {
      const T = api.T
      const s = L.s
      on.forEach((_, i) => {
        const x = L.cx(i % n)
        const y = L.cy(Math.floor(i / n))
        rr(
          g,
          x - s / 2 + 5,
          y - s / 2 + 5,
          s - 10,
          s - 10,
          s * 0.24,
          T.tile,
          T.line,
          2
        )
        g.globalAlpha = glow[i]
        rr(
          g,
          x - s / 2 + 5,
          y - s / 2 + 5,
          s - 10,
          s - 10,
          s * 0.24,
          '#FFC93C',
          '#E39A00',
          2
        )
        disc(g, x, y, s * 0.15, '#FFF6D6')
        g.globalAlpha = 1
      })
      txt(g, 'One tap flips', 148, 462, 15, T.ink, 400, 'right')
      const m = 15
      for (let dy = -1; dy <= 1; dy++)
        for (let dx = -2; dx <= 2; dx++) {
          const yes = shape.some(([a, b]) => a === dx && b === dy)
          if (!yes && Math.abs(dx) === 2 && shape !== KNIGHT) continue
          rr(
            g,
            200 + dx * (m + 3) - m / 2,
            462 + dy * (m + 3) - m / 2,
            m,
            m,
            4,
            yes ? '#FFC93C' : T.tile,
            yes ? '#E39A00' : T.line,
            1.5
          )
        }
    },
    down(p: Pt) {
      this.tap(L.at(p))
    },
    spots: L.spots,
  }
}
