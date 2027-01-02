import {
  COLOURS,
  type Api,
  type G,
  type Pt,
  fit,
  int,
  many,
  ramp,
  rampInt,
  rng,
  rr,
  shuffle,
  txt,
} from '../lib.ts'

export default function create(level: number, api: Api) {
  const r = rng(level * 613 + 5)
  const n = rampInt(level, 6, 24)
  const most = level < 12 ? 2 : level < 50 ? 3 : 4
  const high = rampInt(level, 7, 30)
  const tiles = Array.from({ length: n }, () => ({
    v: int(r, 1, high),
    gone: false,
    on: false,
    s: 1,
    bad: 0,
  }))
  const cols = n <= 9 ? 3 : n <= 16 ? 4 : 5
  const rows = Math.ceil(n / cols)
  const L = fit(cols, rows, 20, 150, 360, 360, 100)
  const size = (k: number) =>
    k <= most ? k : Math.min(most, k - 1 > 1 ? int(r, 2, most) : k)
  // The time allowed is set by how much adding there is to do.
  const limit = Math.round(((n * 2) / (most + 2)) * ramp(level, 9, 11.5) + 4)
  let time = limit
  let started = false
  let target = 0
  let done = false
  let answer: number[] = []
  const live = () => tiles.flatMap((t, i) => (t.gone ? [] : [i]))

  function next() {
    const l = shuffle(r, live())
    answer = l.slice(0, size(l.length))
    target = answer.reduce((s, i) => s + tiles[i].v, 0)
    api.say(`Make ${target}`)
  }
  const status = () =>
    api.hud(`${many(live().length, 'tile')} left`, `${Math.ceil(time)}s`)
  next()
  status()
  const at = (i: number) => {
    const q = Math.floor(i / cols)
    const inRow = Math.min(cols, n - q * cols)
    return { x: L.cx((i % cols) + (cols - inRow) / 2), y: L.cy(q) }
  }

  function tap(i: number) {
    if (done || i < 0 || tiles[i].gone) return
    started = true
    tiles[i].on = !tiles[i].on
    const on = live().filter((j) => tiles[j].on)
    const sum = on.reduce((s, j) => s + tiles[j].v, 0)
    if (sum === target) {
      on.forEach((j) => {
        tiles[j].gone = true
        api.burst(at(j).x, at(j).y, COLOURS[tiles[j].v % 9], 8)
      })
      api.sfx('good')
      if (!live().length) {
        done = true
        api.win(time > limit * 0.4 ? 3 : time > limit * 0.18 ? 2 : 1)
      } else next()
    } else if (sum > target) {
      on.forEach((j) => {
        tiles[j].on = false
        tiles[j].bad = 0.35
      })
      api.sfx('bad')
    } else api.sfx('tap')
    status()
  }

  return {
    tap,
    solution: () => answer,
    limit,
    update(dt: number) {
      tiles.forEach((t) => {
        t.s += ((t.gone ? 0 : t.on ? 1.06 : 1) - t.s) * Math.min(1, dt * 14)
        if (t.bad > 0) t.bad -= dt
      })
      if (!started || done) return
      const was = Math.ceil(time)
      time -= dt
      if (Math.ceil(time) !== was) status()
      if (time <= 0) {
        done = true
        api.lose(`Time’s up, with ${many(live().length, 'tile')} left.`)
      }
    },
    save: () => ({
      gone: tiles.map((t) => t.gone),
      on: tiles.map((t) => t.on),
      time,
      started,
      target,
      answer,
      luck: r.at(),
    }),
    load(s: any) {
      tiles.forEach((t, i) => {
        t.gone = s.gone[i]
        t.on = s.on[i]
      })
      time = s.time
      started = s.started
      target = s.target
      answer = s.answer
      r.go(s.luck)
      api.say(`Make ${target}`)
      status()
    },
    draw(g: G) {
      const T = api.T
      txt(g, 'Make', 200, 24, 16, T.ink, 400)
      txt(g, target, 200, 74, 64, T.ink, 800)
      const k = Math.max(0, time / limit)
      rr(g, 40, 120, 320, 12, 6, T.tile, T.line, 1)
      if (k > 0.02)
        rr(g, 40, 120, 320 * k, 12, 6, k < 0.2 ? COLOURS[0] : T.brand)
      tiles.forEach((t, i) => {
        if (t.s < 0.03) return
        const p = at(i)
        const z = (L.s - 10) * t.s
        const x = p.x + (t.bad > 0 ? Math.sin(t.bad * 50) * 4 : 0)
        rr(
          g,
          x - z / 2,
          p.y - z / 2,
          z,
          z,
          z * 0.24,
          t.on ? T.brand : T.tile,
          t.bad > 0 ? COLOURS[0] : T.line,
          t.bad > 0 ? 3 : 2
        )
        txt(g, t.v, x, p.y, z * 0.42, t.on ? T.onBrand : T.ink, 800)
      })
    },
    down(p: Pt) {
      tap(
        tiles.findIndex(
          (t, i) =>
            !t.gone &&
            Math.abs(p.x - at(i).x) < L.s / 2 &&
            Math.abs(p.y - at(i).y) < L.s / 2
        )
      )
    },
    spots: () => live().map(at),
  }
}
