import {
  COLOURS,
  type Api,
  type Dir,
  type G,
  type Pt,
  W,
  clamp,
  disc,
  int,
  many,
  mark,
  pick,
  rampInt,
  rng,
} from '../lib.ts'

const COLS = 11
const R = W / (COLS * 2 + 1)
const ROW = R * 1.74
const SX = 200
const SY = 484
const LINE = 428

export default function create(level: number, api: Api) {
  const r = rng(level * 547 + 17)
  const kinds = level < 6 ? 3 : level < 30 ? 4 : level < 65 ? 5 : 6
  const order = [0, 1, 2, 3, 4, 5]
  const rows = rampInt(level, 3, 8)
  const misses = rampInt(level, 7, 4)
  // grid[row][col] is a colour or -1. Odd rows sit half a bubble to the right.
  const grid: number[][] = []
  const style = level % 4
  for (let q = 0; q < rows; q++) {
    const row: number[] = []
    for (let c = 0; c < COLS; c++) {
      const near = [row[c - 1], grid[q - 1]?.[c]].filter(
        (x) => x !== undefined && x >= 0
      )
      const gap =
        (style === 1 && q > 1 && (c + q) % 5 === 0) ||
        (style === 2 && q > 2 && Math.abs(c - 5) < 2) ||
        (style === 3 && q > rows - 3 && c % 3 === 0)
      row.push(
        gap
          ? -1
          : near.length && r() < 0.48
            ? pick(r, near)
            : order[int(r, 0, kinds - 1)]
      )
    }
    grid.push(row)
  }
  let drop = 0
  let sink = 0
  let odd = 0
  let missed = 0
  let angle = -Math.PI / 2
  let aiming = false
  let turn = 0
  let done = false
  let shots = 0
  let fly: { x: number; y: number; vx: number; vy: number; c: number } | null =
    null
  const falls: { x: number; y: number; vy: number; c: number }[] = []

  const X = (q: number, c: number) => R + c * R * 2 + ((q + odd) % 2 ? R : 0)
  const Y = (q: number) => R + 8 + q * ROW + drop * ROW
  const left = () => [...new Set(grid.flat().filter((c) => c >= 0))]
  const count = () => grid.flat().filter((c) => c >= 0).length
  const deal = () => {
    const l = left()
    return l.length ? pick(r, l) : 0
  }
  let now = deal()
  let next = deal()
  const status = () =>
    api.hud(many(count(), 'bubble'), `Drops in ${misses - missed}`)
  prune()
  status()

  function around(q: number, c: number) {
    const s = (q + odd) % 2 ? 0 : -1
    return [
      [q, c - 1],
      [q, c + 1],
      [q - 1, c + s],
      [q - 1, c + s + 1],
      [q + 1, c + s],
      [q + 1, c + s + 1],
    ].filter(([a, b]) => a >= 0 && b >= 0 && b < COLS && a < grid.length)
  }
  function group(q: number, c: number) {
    const col = grid[q][c]
    const seen = new Set([q * COLS + c])
    for (const i of seen)
      for (const [a, b] of around(Math.floor(i / COLS), i % COLS))
        if (grid[a][b] === col) seen.add(a * COLS + b)
    return [...seen]
  }
  function loose() {
    const seen = new Set<number>()
    grid[0]?.forEach((v, c) => v >= 0 && seen.add(c))
    for (const i of seen)
      for (const [a, b] of around(Math.floor(i / COLS), i % COLS))
        if (grid[a][b] >= 0) seen.add(a * COLS + b)
    return grid.flatMap((row, q) =>
      row.flatMap((v, c) =>
        v >= 0 && !seen.has(q * COLS + c) ? [q * COLS + c] : []
      )
    )
  }
  function prune() {
    for (const i of loose()) grid[Math.floor(i / COLS)][i % COLS] = -1
  }

  /** Follow a shot until it sticks. Used for the aiming dots and the real thing. */
  function trace(a: number) {
    let x = SX
    let y = SY
    let vx = Math.cos(a) * 4
    const vy = Math.sin(a) * 4
    const dots: Pt[] = []
    for (let k = 0; k < 900; k++) {
      x += vx
      y += vy
      if (x < R || x > W - R) {
        vx *= -1
        x = clamp(x, R, W - R)
      }
      if (k % 6 === 3) dots.push({ x, y })
      const hit = touching(x, y)
      if (hit) return { ...hit, dots }
    }
    return null
  }
  function touching(x: number, y: number) {
    let near = y <= Y(0)
    for (let q = 0; q < grid.length && !near; q++) {
      if (Math.abs(Y(q) - y) > R * 2) continue
      for (let c = 0; c < COLS; c++)
        if (grid[q][c] >= 0 && Math.hypot(X(q, c) - x, Y(q) - y) < R * 1.78)
          near = true
    }
    if (!near) return null
    let best = { q: 0, c: 0, d: 1e9 }
    for (let q = 0; q <= grid.length; q++)
      for (let c = 0; c < COLS; c++) {
        if (grid[q]?.[c] >= 0) continue
        const d = Math.hypot(X(q, c) - x, Y(q) - y)
        if (d < best.d) best = { q, c, d }
      }
    return { q: best.q, c: best.c }
  }

  function land(q: number, c: number, col: number) {
    while (grid.length <= q) grid.push(new Array(COLS).fill(-1))
    grid[q][c] = col
    const g = group(q, c)
    if (g.length >= 3) {
      const pop = (i: number, falling: boolean) => {
        const a = Math.floor(i / COLS)
        const b = i % COLS
        if (falling)
          falls.push({
            x: X(a, b),
            y: Y(a),
            vy: -60 - Math.random() * 80,
            c: grid[a][b],
          })
        else api.burst(X(a, b), Y(a), COLOURS[grid[a][b]], 6)
        grid[a][b] = -1
      }
      g.forEach((i) => pop(i, false))
      const l = loose()
      l.forEach((i) => pop(i, true))
      api.sfx(l.length ? 'good' : 'pop')
    } else {
      api.sfx('move')
      if (++missed >= misses) {
        missed = 0
        drop++
        sink = 1
        api.sfx('bad')
      }
    }
    while (grid.length && grid[grid.length - 1].every((v) => v < 0)) grid.pop()
    if (!count()) {
      done = true
      const par = rows * 4 + kinds * 2
      api.hud('All clear')
      return api.win(shots <= par ? 3 : shots <= par * 1.6 ? 2 : 1)
    }
    if (Y(grid.length - 1) + R > LINE) {
      done = true
      api.lose('They reached the line.')
    }
    const l = left()
    if (!l.includes(now)) now = deal()
    if (!l.includes(next)) next = deal()
    status()
  }
  function shoot() {
    if (fly || done) return
    shots++
    fly = { x: SX, y: SY, vx: Math.cos(angle), vy: Math.sin(angle), c: now }
    now = next
    next = deal()
    api.sfx('tap')
  }
  const swap = () => {
    if (fly || done) return
    ;[now, next] = [next, now]
    api.sfx('tap')
  }
  const point = (p: Pt) => {
    angle = clamp(
      Math.atan2(Math.min(p.y, SY - 8) - SY, p.x - SX),
      -Math.PI + 0.16,
      -0.16
    )
  }

  return {
    busy: () => !!fly,
    trace,
    grid,
    group,
    now: () => now,
    next: () => next,
    swap,
    setAngle: (a: number) => (angle = a),
    fire: shoot,
    hold: (x: number) => (turn = x),
    dir(d: Dir) {
      if (d === 'down') swap()
    },
    noSwipe: true,
    down(p: Pt) {
      if (p.y > SY - 24 && p.x < 130) return swap()
      aiming = true
      point(p)
    },
    move(p: Pt) {
      if (aiming) point(p)
    },
    up(p: Pt) {
      if (!aiming) return
      aiming = false
      // Letting go below the shooter cancels the shot.
      if (p.y < SY + 16) shoot()
    },
    update(dt: number) {
      if (turn) angle = clamp(angle + turn * dt * 1.5, -Math.PI + 0.16, -0.16)
      if (sink > 0) sink = Math.max(0, sink - dt * 4)
      for (const f of falls) {
        f.vy += 1100 * dt
        f.y += f.vy * dt
      }
      while (falls.length && falls[0].y > 560) falls.shift()
      if (!fly) return
      for (let k = 0; k < 2 && fly; k++) {
        fly.x += fly.vx * 400 * dt
        fly.y += fly.vy * 400 * dt
        if (fly.x < R || fly.x > W - R) {
          fly.vx *= -1
          fly.x = clamp(fly.x, R, W - R)
        }
        const hit = touching(fly.x, fly.y)
        if (hit) {
          const c: number = fly.c
          fly = null
          land(hit.q, hit.c, c)
        }
      }
    },
    save: () => ({
      grid,
      drop,
      missed,
      shots,
      now,
      next,
      fly,
      angle,
      luck: r.at(),
    }),
    load(s: any) {
      grid.splice(0, grid.length, ...s.grid)
      drop = s.drop
      missed = s.missed
      shots = s.shots
      now = s.now
      next = s.next
      fly = s.fly
      angle = s.angle
      r.go(s.luck)
      status()
    },
    draw(g: G) {
      const T = api.T
      const ball = (x: number, y: number, c: number, s = R - 0.6) => {
        disc(g, x, y, s, COLOURS[c], 'rgba(0,0,0,.16)', 1.5)
        mark(g, c, x, y, s * 0.42, 'rgba(255,255,255,.9)')
      }
      const up = sink * ROW
      if (drop) {
        g.fillStyle = T.dim
        g.fillRect(0, 0, W, 8 + drop * ROW - up)
      }
      g.strokeStyle = T.line
      g.lineWidth = 2
      g.setLineDash([6, 8])
      g.beginPath()
      g.moveTo(0, LINE)
      g.lineTo(W, LINE)
      g.stroke()
      g.setLineDash([])
      if (!fly && !done) {
        trace(angle)
          ?.dots.slice(0, aiming || turn ? 60 : 7)
          .forEach((d) => disc(g, d.x, d.y, 2.6, T.dim))
      }
      grid.forEach((row, q) =>
        row.forEach((v, c) => v >= 0 && ball(X(q, c), Y(q) - up, v))
      )
      falls.forEach((f) => ball(f.x, f.y, f.c))
      if (!done) {
        disc(g, SX, SY, R + 7, T.tile, T.line, 2)
        ball(SX, SY, now)
        ball(SX - 90, SY + 6, next, R * 0.72)
      }
      if (fly) ball(fly.x, fly.y, fly.c)
    },
  }
}
