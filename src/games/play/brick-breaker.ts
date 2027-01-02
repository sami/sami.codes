import {
  COLOURS,
  type Api,
  type G,
  type Pt,
  W,
  H,
  clamp,
  disc,
  hearts,
  int,
  many,
  mark,
  ramp,
  rampInt,
  rng,
  rr,
} from '../lib.ts'

const COLS = 10
const BW = 38
const BH = 20
const TOP = 34
const BAT = 478
const R = 6.5

/** Wall patterns. Each gives how tough a brick is, 0 for no brick. */
const WALLS: ((c: number, r: number, n: number) => number)[] = [
  () => 1,
  (c, r) => ((c + r) % 2 ? 0 : 1),
  (c, r, n) => (c >= r - (n - 5) && c < COLS - r + (n - 5) ? 1 : 0),
  (c, r) => (c % 3 === 2 ? 0 : 1 + (r === 0 ? 1 : 0)),
  (c, r, n) =>
    r === 0 || r === n - 1 || c === 0 || c === 9
      ? 2
      : c > 2 && c < 7 && r > 1 && r < n - 2
        ? 1
        : 0,
  (_, r) => (r % 2 ? 0 : 1 + (r % 4 === 0 ? 1 : 0)),
  (c, r, n) =>
    Math.abs(c - 4.5) + Math.abs(r - (n - 1) / 2) * 1.3 < 5.2 ? 1 : 0,
  (c, r) => ((c >> 1) % 2 === (r >> 1) % 2 ? 1 : 0),
  (c, r) => (Math.abs(((c + r * 2) % 10) - 5) < 3 ? 1 : 0),
  (c, r, n) => (c < 4 || c > 5 ? 1 : r === n - 1 ? 2 : 0),
  (c, r) => (Math.abs(Math.sin(c * 0.7 + 0.35) * 3 - r + 3) < 2.5 ? 1 : 0),
  (c, r, n) => (Math.abs(c - 4.5) > 4 - Math.abs(r - (n - 1) / 2) ? 1 : 0),
]

export default function create(level: number, api: Api) {
  const r = rng(level * 457 + 13)
  const rows = rampInt(level, 4, 9)
  const pat = WALLS[(level - 1) % WALLS.length]
  const tough = ramp(level, 0, 0.5)
  const steel = level > 25 ? ramp(level, 0.02, 0.1) : 0
  const bricks: {
    x: number
    y: number
    hp: number
    c: number
    flash: number
  }[] = []
  for (let q = 0; q < rows; q++)
    for (let c = 0; c < COLS; c++) {
      let hp = pat(c, q, rows)
      if (!hp) continue
      if (r() < tough) hp++
      // Steel never breaks, so it only goes where the ball can get round it.
      if (c % 3 === 1 && q % 2 === 1 && r() < steel * 6) hp = -1
      bricks.push({
        x: 10 + c * BW,
        y: TOP + q * BH,
        hp: Math.min(hp, 3),
        c: q % 9,
        flash: 0,
      })
    }
  const speed = ramp(level, 250, 385)
  let life = 3
  let bat = 200
  let aim = 200
  let push = 0
  let wide = 0
  let slow = 0
  let time = 0
  let quiet = 0
  let done = false
  let balls: { x: number; y: number; vx: number; vy: number }[] = []
  let drops: { x: number; y: number; kind: number }[] = []
  let held = true
  const half = () => (wide > 0 ? 54 : ramp(level, 40, 31))
  const left = () => bricks.filter((b) => b.hp > 0).length
  const status = () => api.hud(many(left(), 'brick'), hearts(life))
  status()

  function launch() {
    if (!held || done) return
    held = false
    const a = -Math.PI / 2 + (r() - 0.5) * 0.7
    balls = [{ x: bat, y: BAT - 12, vx: Math.cos(a), vy: Math.sin(a) }]
    api.sfx('bounce')
  }
  function smash(b: (typeof bricks)[0]) {
    b.flash = 0.12
    if (b.hp < 0) return api.sfx('bounce')
    b.hp--
    quiet = 0
    if (b.hp) return api.sfx('bounce')
    api.sfx('pop')
    api.burst(b.x + BW / 2, b.y + BH / 2, COLOURS[b.c], 7)
    if (r() < 0.13) drops.push({ x: b.x + BW / 2, y: b.y, kind: int(r, 0, 2) })
    status()
    if (!left()) {
      done = true
      api.win(life)
    }
  }

  return {
    state: () => ({ balls, bat, held, drops }),
    aimAt: (x: number) => (aim = x),
    fire: launch,
    hold: (x: number) => (push = x),
    down(p: Pt) {
      aim = p.x
      launch()
    },
    move(p: Pt) {
      aim = p.x
    },
    hover: true,
    update(dt: number) {
      time += dt
      if (push) aim = bat + push * 440 * dt
      const h = half()
      bat += clamp(aim - bat, -1100 * dt, 1100 * dt)
      bat = clamp(bat, h + 4, W - h - 4)
      if (push) aim = bat
      if (wide > 0) wide -= dt
      if (slow > 0) slow -= dt
      for (const b of bricks) if (b.flash > 0) b.flash -= dt
      if (held || done) return
      const v = speed * (slow > 0 ? 0.66 : 1) * dt
      quiet += dt
      for (const b of balls) {
        // One axis at a time, so the ball can't slip through a corner.
        for (const axis of ['x', 'y'] as const) {
          const d = axis === 'x' ? b.vx * v : b.vy * v
          b[axis] += d
          const hit = bricks.find(
            (k) =>
              k.hp &&
              b.x + R > k.x &&
              b.x - R < k.x + BW &&
              b.y + R > k.y &&
              b.y - R < k.y + BH
          )
          if (hit) {
            b[axis] -= d
            if (axis === 'x') b.vx *= -1
            else b.vy *= -1
            smash(hit)
            if (done) return
          }
        }
        if (b.x < R + 2) b.vx = Math.abs(b.vx)
        if (b.x > W - R - 2) b.vx = -Math.abs(b.vx)
        if (b.y < R + 6) b.vy = Math.abs(b.vy)
        if (
          b.vy > 0 &&
          b.y + R > BAT - 6 &&
          b.y < BAT + 8 &&
          Math.abs(b.x - bat) < h + R
        ) {
          const a = -Math.PI / 2 + clamp((b.x - bat) / h, -1, 1) * 1.05
          b.vx = Math.cos(a)
          b.vy = Math.sin(a)
          b.y = BAT - 6 - R
          api.sfx('bounce')
        }
        // Never let it get stuck going side to side, or round and round.
        if (Math.abs(b.vy) < 0.2) b.vy = b.vy < 0 ? -0.24 : 0.24
        if (quiet > 9) {
          const a = Math.atan2(b.vy, b.vx) + (r() - 0.5) * 1.1
          b.vx = Math.cos(a)
          b.vy = Math.sin(a)
        }
        const m = Math.hypot(b.vx, b.vy)
        b.vx /= m
        b.vy /= m
      }
      if (quiet > 9) quiet = 4
      balls = balls.filter((b) => b.y < H + 10)
      for (const d of drops) {
        d.y += 130 * dt
        if (d.y > BAT - 12 && d.y < BAT + 14 && Math.abs(d.x - bat) < h + 12) {
          d.y = 999
          api.sfx('good')
          if (d.kind === 0) wide = 14
          if (d.kind === 1) slow = 9
          if (d.kind === 2 && balls.length) {
            const b = balls[0]
            for (const t of [-0.5, 0.5]) {
              const a = Math.atan2(b.vy, b.vx) + t
              balls.push({ x: b.x, y: b.y, vx: Math.cos(a), vy: Math.sin(a) })
            }
          }
          api.say(['Wider bat', 'Slower ball', 'Extra balls'][d.kind])
        }
      }
      drops = drops.filter((d) => d.y < H)
      if (!balls.length) {
        life--
        drops = []
        wide = slow = 0
        api.sfx('bad')
        if (!life) {
          done = true
          api.lose(`${many(left(), 'brick')} to go.`)
        } else held = true
        status()
      }
    },
    save: () => ({
      hp: bricks.map((b) => b.hp),
      life,
      bat,
      wide,
      slow,
      held,
      balls,
      drops,
      quiet,
      luck: r.at(),
    }),
    load(s: any) {
      s.hp.forEach((v: number, i: number) => (bricks[i].hp = v))
      life = s.life
      bat = aim = s.bat
      wide = s.wide
      slow = s.slow
      held = s.held
      balls = s.balls
      drops = s.drops
      quiet = s.quiet
      r.go(s.luck)
      status()
    },
    draw(g: G) {
      const T = api.T
      for (const b of bricks) {
        if (!b.hp) continue
        rr(
          g,
          b.x + 1.5,
          b.y + 1.5,
          BW - 3,
          BH - 3,
          6,
          b.flash > 0 ? '#fff' : b.hp < 0 ? T.dim : COLOURS[b.c]
        )
        if (b.hp < 0) {
          disc(g, b.x + 8, b.y + BH / 2, 2, T.bg)
          disc(g, b.x + BW - 8, b.y + BH / 2, 2, T.bg)
        }
        // One white line for every extra hit it needs
        for (let k = 1; k < b.hp; k++)
          rr(
            g,
            b.x + 7,
            b.y + 2 + k * 4.5,
            BW - 14,
            2.5,
            1,
            'rgba(255,255,255,.8)'
          )
      }
      const h = half()
      rr(g, bat - h, BAT - 6, h * 2, 13, 7, T.brand)
      for (const d of drops) {
        rr(
          g,
          d.x - 15,
          d.y - 11,
          30,
          22,
          11,
          ['#9B4DF0', '#12A9B8', '#F4761B'][d.kind],
          '#fff',
          2
        )
        if (d.kind === 0) rr(g, d.x - 8, d.y - 2, 16, 4, 2, '#fff')
        else if (d.kind === 1) mark(g, 7, d.x, d.y, 6)
        else for (const k of [-6, 0, 6]) disc(g, d.x + k, d.y, 2.4, '#fff')
      }
      if (held) disc(g, bat, BAT - 13, R, T.ink)
      for (const b of balls) disc(g, b.x, b.y, R, T.ink)
      if (held && !done) {
        g.globalAlpha = 0.45 + 0.35 * Math.sin(time * 4)
        g.strokeStyle = T.ink
        g.lineWidth = 3
        g.lineCap = 'round'
        g.setLineDash([2, 9])
        g.beginPath()
        g.moveTo(bat, BAT - 28)
        g.lineTo(bat, BAT - 90)
        g.stroke()
        g.setLineDash([])
        g.globalAlpha = 1
      }
    },
  }
}
