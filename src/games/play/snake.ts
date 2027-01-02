import {
  COLOURS,
  type Api,
  type Dir,
  type G,
  DIRS,
  disc,
  fit,
  hearts,
  many,
  path,
  ramp,
  rampInt,
  rng,
  rr,
} from '../lib.ts'

const C = 16
const R = 20
const N = C * R

/** Wall layouts. Each says whether a square is wall. */
const MAPS: ((c: number, r: number, k: number) => boolean)[] = [
  () => false,
  (c, r) => (r === 6 || r === 13) && c > 3 && c < 12,
  (c, r) => (c === 4 || c === 11) && r > 4 && r < 15,
  (c, r) => (c < 5 || c > 10) && (r === 5 || r === 14) && c > 0 && c < 15,
  (c, r) => (c === 7 || c === 8) && (r < 6 || r > 13),
  (c, r) => c % 5 === 3 && r % 5 === 2,
  (c, r) => (r === 4 && c < 11) || (r === 15 && c > 4),
  (c, r) => (r === 5 || r === 14) && c !== 3 && c !== 12 && c !== 4 && c !== 11,
  (c, r) =>
    ((c === 3 || c === 12) && r > 2 && r < 17 && r !== 9 && r !== 10) ||
    (r === 9 && c > 6 && c < 9),
  (c, r, k) => c > 1 && c < 14 && (c * 7 + r * 11 + k * 5) % 23 === 0,
  (c, r) => r % 5 === 4 && (Math.floor(r / 5) % 2 ? c > 4 : c < 11),
  (c, r) =>
    Math.abs(c - 7.5) + Math.abs(r - 9.5) === 6 &&
    c !== 7 &&
    c !== 8 &&
    Math.abs(r - 9.5) > 1,
]

export default function create(level: number, api: Api) {
  const r = rng(level * 733 + 1)
  const L = fit(C, R, 6, 8, 388, 504)
  const map = level <= 3 ? 0 : 1 + ((level * 5) % (MAPS.length - 1))
  const wall = Array.from({ length: N }, (_, i) =>
    MAPS[map](i % C, Math.floor(i / C), level)
  )
  // After level 40 the edges stop wrapping round.
  const edges = level > 40
  const need = rampInt(level, 5, 20)
  const rate = ramp(level, 5.2, 10.5)
  const home = (() => {
    for (let q = R - 2; q > 1; q--)
      for (let c = 4; c < C - 4; c++) {
        const i = q * C + c
        if ([0, 1, 2, 3].every((k) => !wall[i + k] && !wall[i + k - C]))
          return i
      }
    return C * 10 + 4
  })()
  let body: number[] = []
  let way: Dir = 'right'
  let turns: Dir[] = []
  let going = false
  let clock = 0
  let eaten = 0
  let grow = 0
  let life = 3
  let apple = -1
  let hurt = 0
  let done = false
  const status = () => api.hud(`${eaten} of ${need} apples`, hearts(life))

  function next(i: number, d: Dir) {
    const [dx, dy] = DIRS[d]
    let c = (i % C) + dx
    let q = Math.floor(i / C) + dy
    if (edges && (c < 0 || q < 0 || c >= C || q >= R)) return -1
    c = (c + C) % C
    q = (q + R) % R
    return wall[q * C + c] ? -1 : q * C + c
  }
  const reach = new Set([home])
  for (const i of reach)
    for (const d of Object.keys(DIRS) as Dir[])
      if (next(i, d) >= 0) reach.add(next(i, d))

  function place() {
    const free = [...reach].filter((i) => !body.includes(i))
    // Skip dead ends, where nobody could get back out.
    const good = free.filter(
      (i) =>
        (Object.keys(DIRS) as Dir[]).filter((d) => next(i, d) >= 0).length > 2
    )
    apple = (good.length ? good : free)[
      Math.floor(r() * (good.length || free.length))
    ]
  }
  function reset() {
    body = [home + 2, home + 1, home]
    way = 'right'
    turns = []
    going = false
    grow = Math.min(eaten, 12)
  }
  reset()
  place()
  status()

  return {
    get body() {
      return body
    },
    get apple() {
      return apple
    },
    get going() {
      return going
    },
    next,
    dir(d: Dir) {
      const last = turns[turns.length - 1] ?? way
      const [ax, ay] = DIRS[last]
      const [bx, by] = DIRS[d]
      if (ax + bx === 0 && ay + by === 0) {
        if (!going) return
        return
      }
      going = true
      if (d !== last && turns.length < 3) turns.push(d)
    },
    update(dt: number) {
      if (hurt > 0) hurt -= dt
      if (!going || done) return
      clock += dt * rate
      if (clock < 1) return
      clock -= 1
      way = turns.shift() ?? way
      const to = next(body[0], way)
      const tail = grow > 0 ? body : body.slice(0, -1)
      if (to < 0 || tail.includes(to)) {
        life--
        hurt = 0.5
        api.sfx('bad')
        api.burst(
          L.cx(body[0] % C),
          L.cy(Math.floor(body[0] / C)),
          COLOURS[0],
          16
        )
        if (!life) {
          done = true
          api.lose(`${many(need - eaten, 'apple')} to go.`)
        } else {
          reset()
          if (body.includes(apple)) place()
        }
        status()
        return
      }
      body.unshift(to)
      if (to === apple) {
        eaten++
        grow += 2
        api.sfx('good')
        api.burst(L.cx(to % C), L.cy(Math.floor(to / C)), COLOURS[0], 10)
        if (eaten >= need) {
          done = true
          api.win(life)
        } else place()
        status()
      }
      if (grow > 0) grow--
      else body.pop()
    },
    save: () => ({
      body,
      way,
      clock,
      eaten,
      grow,
      life,
      apple,
      luck: r.at(),
    }),
    load(s: any) {
      // It waits for the first swipe, so nobody comes back to a crash.
      body = s.body
      way = s.way
      turns = []
      clock = s.clock
      eaten = s.eaten
      grow = s.grow
      life = s.life
      apple = s.apple
      r.go(s.luck)
      status()
    },
    draw(g: G) {
      const T = api.T
      const s = L.s
      rr(
        g,
        L.x - 3,
        L.y - 3,
        C * s + 6,
        R * s + 6,
        14,
        T.tile,
        edges ? T.ink : T.line,
        edges ? 4 : 2
      )
      for (let i = 0; i < N; i++)
        if (wall[i])
          rr(
            g,
            L.x + (i % C) * s + 1,
            L.y + Math.floor(i / C) * s + 1,
            s - 2,
            s - 2,
            6,
            T.dim
          )
      const ax = L.cx(apple % C)
      const ay = L.cy(Math.floor(apple / C))
      if (!done || !life) {
        disc(g, ax, ay + 1, s * 0.4, COLOURS[0])
        g.strokeStyle = '#23A566'
        g.lineWidth = 3
        g.lineCap = 'round'
        g.beginPath()
        g.moveTo(ax, ay - s * 0.3)
        g.lineTo(ax + s * 0.16, ay - s * 0.52)
        g.stroke()
      }
      // Draw the body in runs, so wrapping round an edge doesn't draw a line across.
      const col = hurt > 0 && Math.sin(hurt * 40) > 0 ? COLOURS[0] : '#23A566'
      let run: { x: number; y: number }[] = []
      body.forEach((b, k) => {
        const p = { x: L.cx(b % C), y: L.cy(Math.floor(b / C)) }
        const q = run[run.length - 1]
        if (k && q && Math.abs(q.x - p.x) + Math.abs(q.y - p.y) > s * 1.5) {
          path(g, run, col, s * 0.72)
          run = []
        }
        run.push(p)
      })
      path(g, run, col, s * 0.72)
      const hx = L.cx(body[0] % C)
      const hy = L.cy(Math.floor(body[0] / C))
      const [dx, dy] = DIRS[turns[0] ?? way]
      for (const e of [-1, 1]) {
        disc(g, hx + dx * 4 + dy * e * 5, hy + dy * 4 + dx * e * 5, 3.8, '#fff')
        disc(
          g,
          hx + dx * 5.4 + dy * e * 5,
          hy + dy * 5.4 + dx * e * 5,
          2,
          '#1b1b1b'
        )
      }
    },
  }
}
