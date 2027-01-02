import {
  type Api,
  type G,
  type Pt,
  H,
  W,
  clamp,
  disc,
  poly,
  rr,
  txt,
} from '../lib.ts'
import levels from '../levels/mini-golf.ts'

export interface Hole {
  tee: [number, number]
  cup: [number, number]
  walls: number[][]
  water: number[][]
  sand: number[][]
  /** x, y, w, h, pushX, pushY */
  slope: number[][]
  /** x, y, r */
  bump: number[][]
  par: number
  /** One way round: angle in 60ths of a turn, then power. For the checker. */
  answer?: number[][]
}
export const BALL = 7
const CUP = 12
const MAX = 620
const EDGE = 12
const inside = (b: number[], x: number, y: number) =>
  x > b[0] && x < b[0] + b[2] && y > b[1] && y < b[1] + b[3]

export interface Ball {
  x: number
  y: number
  vx: number
  vy: number
}
/** One 1/240s step. The level maker uses this too, so every par is real. */
export function roll(
  k: Hole,
  b: Ball
): '' | 'wall' | 'cup' | 'water' | 'stop' | 'bump' {
  const dt = 1 / 240
  let out: ReturnType<typeof roll> = ''
  for (const s of k.slope)
    if (inside(s, b.x, b.y)) {
      b.vx += s[4] * dt
      b.vy += s[5] * dt
    }
  const v = Math.hypot(b.vx, b.vy)
  const drag = (k.sand.some((s) => inside(s, b.x, b.y)) ? 720 : 150) * dt
  const onSlope = k.slope.some((s) => inside(s, b.x, b.y))
  if (v <= drag) {
    b.vx = b.vy = 0
    if (!onSlope) return 'stop'
  } else {
    b.vx -= (b.vx / v) * drag
    b.vy -= (b.vy / v) * drag
  }
  b.x += b.vx * dt
  b.y += b.vy * dt
  const keep = 0.78
  if (b.x < EDGE + BALL) {
    b.x = EDGE + BALL
    b.vx = Math.abs(b.vx) * keep
    out = 'wall'
  }
  if (b.x > W - EDGE - BALL) {
    b.x = W - EDGE - BALL
    b.vx = -Math.abs(b.vx) * keep
    out = 'wall'
  }
  if (b.y < EDGE + BALL) {
    b.y = EDGE + BALL
    b.vy = Math.abs(b.vy) * keep
    out = 'wall'
  }
  if (b.y > H - EDGE - BALL) {
    b.y = H - EDGE - BALL
    b.vy = -Math.abs(b.vy) * keep
    out = 'wall'
  }
  const shove = (nx: number, ny: number, d: number, gain: number) => {
    b.x += nx * d
    b.y += ny * d
    const into = b.vx * nx + b.vy * ny
    if (into < 0) {
      b.vx -= (1 + gain) * into * nx
      b.vy -= (1 + gain) * into * ny
    }
  }
  for (const w of k.walls) {
    const px = clamp(b.x, w[0], w[0] + w[2])
    const py = clamp(b.y, w[1], w[1] + w[3])
    const d = Math.hypot(b.x - px, b.y - py)
    if (d < BALL && d > 0) {
      shove((b.x - px) / d, (b.y - py) / d, BALL - d, keep)
      out = 'wall'
    }
  }
  for (const c of k.bump) {
    const d = Math.hypot(b.x - c[0], b.y - c[1])
    if (d < c[2] + BALL && d > 0) {
      shove((b.x - c[0]) / d, (b.y - c[1]) / d, c[2] + BALL - d, 1.15)
      out = 'bump'
    }
  }
  if (k.water.some((w) => inside(w, b.x, b.y))) return 'water'
  const dc = Math.hypot(b.x - k.cup[0], b.y - k.cup[1])
  if (dc < CUP && Math.hypot(b.vx, b.vy) < 380) return 'cup'
  return out
}

export default function create(level: number, api: Api) {
  const k = levels[level - 1] as unknown as Hole
  const ball: Ball = { x: k.tee[0], y: k.tee[1], vx: 0, vy: 0 }
  const limit = k.par + 4
  let from = { x: ball.x, y: ball.y }
  let shots = 0
  let rolling = false
  let life = 0
  let drag: { a: Pt; b: Pt } | null = null
  let angle = Math.atan2(k.cup[1] - k.tee[1], k.cup[0] - k.tee[0])
  let power = 0.5
  let keys = false
  let turnX = 0
  let turnY = 0
  let sunk = 0
  let splash = 0
  let time = 0
  let done = false
  const status = () =>
    api.hud(`Shot ${Math.min(shots + 1, limit)} of ${limit}`, `Par ${k.par}`)
  status()

  function hit(a: number, p: number) {
    if (rolling || done || splash > 0) return
    from = { x: ball.x, y: ball.y }
    const v = MAX * clamp(p, 0.05, 1)
    ball.vx = Math.cos(a) * v
    ball.vy = Math.sin(a) * v
    rolling = true
    life = 0
    shots++
    api.sfx('bounce')
  }
  function rest() {
    rolling = false
    ball.vx = ball.vy = 0
    angle = Math.atan2(k.cup[1] - ball.y, k.cup[0] - ball.x)
    status()
    if (shots >= limit) {
      done = true
      api.lose(`That’s ${limit} shots. Par is ${k.par}.`)
    }
  }
  const aim = () => {
    if (!drag) return null
    const dx = drag.a.x - drag.b.x
    const dy = drag.a.y - drag.b.y
    const d = Math.hypot(dx, dy)
    return d < 12 ? null : { a: Math.atan2(dy, dx), p: clamp(d / 150, 0.05, 1) }
  }

  return {
    hole: k,
    hit,
    ready: () => !rolling && !done && splash <= 0,
    fire() {
      keys = true
      hit(angle, power)
    },
    hold(x: number, y: number) {
      if (x || y) keys = true
      turnX = x
      turnY = y
    },
    down(p: Pt) {
      if (rolling || done) return
      keys = false
      drag = { a: p, b: p }
    },
    move(p: Pt) {
      if (drag) drag.b = p
    },
    up() {
      const s = aim()
      drag = null
      if (s) hit(s.a, s.p)
    },
    update(dt: number) {
      time += dt
      if (turnX) angle += turnX * dt * 1.4
      if (turnY) power = clamp(power - turnY * dt * 0.7, 0.05, 1)
      if (sunk > 0) sunk = Math.min(1, sunk + dt * 5)
      if (splash > 0 && (splash -= dt) <= 0) {
        ball.x = from.x
        ball.y = from.y
        rest()
      }
      if (!rolling) return
      life += dt
      for (let i = Math.round(dt * 240); i > 0 && rolling; i--) {
        const e = roll(k, ball)
        if (e === 'wall') {
          if (Math.hypot(ball.vx, ball.vy) > 60) api.sfx('tap')
        } else if (e === 'bump') api.sfx('pop')
        else if (e === 'cup') {
          rolling = false
          done = true
          sunk = 0.01
          api.sfx('good')
          api.burst(k.cup[0], k.cup[1], '#F2B600', 20)
          if (shots === 1) api.say('Hole in one!')
          api.win(shots <= k.par ? 3 : shots <= k.par + 2 ? 2 : 1)
        } else if (e === 'water') {
          rolling = false
          splash = 0.6
          api.sfx('bad')
          api.burst(ball.x, ball.y, '#7CC7F5', 18)
        } else if (e === 'stop' || life > 14) rest()
      }
    },
    save: () => ({ ball, from, shots, rolling, life, splash }),
    load(s: any) {
      Object.assign(ball, s.ball)
      from = s.from
      shots = s.shots
      rolling = s.rolling
      life = s.life
      splash = s.splash
      angle = Math.atan2(k.cup[1] - ball.y, k.cup[0] - ball.x)
      status()
    },
    draw(g: G) {
      rr(g, 1, 1, W - 2, H - 2, 24, '#8A5A3B')
      g.save()
      g.beginPath()
      g.roundRect(EDGE, EDGE, W - EDGE * 2, H - EDGE * 2, 14)
      g.clip()
      for (let i = 0; i < 9; i++) {
        g.fillStyle = i % 2 ? '#5DB567' : '#66BE70'
        g.fillRect(0, i * 60, W, 60)
      }
      for (const s of k.sand)
        rr(g, s[0], s[1], s[2], s[3], 20, '#F0D9A0', '#DCC07E', 3)
      for (const w of k.water) {
        rr(g, w[0], w[1], w[2], w[3], 14, '#4DB2EC', '#2F8FCB', 3)
        g.strokeStyle = 'rgba(255,255,255,.6)'
        g.lineWidth = 2
        g.lineCap = 'round'
        for (let y = w[1] + 14; y < w[1] + w[3] - 8; y += 22)
          for (
            let x = w[0] + 16 + ((y * 7) % 20);
            x < w[0] + w[2] - 20;
            x += 46
          ) {
            g.beginPath()
            g.arc(
              x + 6 + Math.sin(time * 1.5 + y) * 2,
              y + 6,
              8,
              Math.PI * 1.25,
              Math.PI * 1.75
            )
            g.stroke()
          }
      }
      for (const s of k.slope) {
        rr(g, s[0], s[1], s[2], s[3], 12, 'rgba(255,255,255,.2)')
        const a = Math.atan2(s[5], s[4])
        g.strokeStyle = 'rgba(255,255,255,.85)'
        g.lineWidth = 3
        g.lineCap = g.lineJoin = 'round'
        const f = (time * 22) % 30
        g.save()
        g.beginPath()
        g.rect(s[0], s[1], s[2], s[3])
        g.clip()
        for (let y = s[1] - 15; y < s[1] + s[3] + 30; y += 30)
          for (let x = s[0] - 15; x < s[0] + s[2] + 30; x += 30) {
            g.save()
            g.translate(x + Math.cos(a) * f, y + Math.sin(a) * f)
            g.rotate(a)
            g.beginPath()
            g.moveTo(-4, -6)
            g.lineTo(3, 0)
            g.lineTo(-4, 6)
            g.stroke()
            g.restore()
          }
        g.restore()
      }
      disc(g, k.cup[0], k.cup[1], CUP, '#1F3B26')
      for (const w of k.walls) {
        rr(g, w[0], w[1] + 3, w[2], w[3], 5, 'rgba(0,0,0,.2)')
        rr(g, w[0], w[1], w[2], w[3], 5, '#A8714B', '#7C4A26', 2)
      }
      for (const b of k.bump) {
        disc(g, b[0], b[1], b[2], '#E5484D', '#fff', 3)
        disc(g, b[0], b[1], b[2] * 0.45, '#fff')
      }
      // Flag
      g.strokeStyle = '#fff'
      g.lineWidth = 3
      g.beginPath()
      g.moveTo(k.cup[0], k.cup[1])
      g.lineTo(k.cup[0], k.cup[1] - 44)
      g.stroke()
      const wave = Math.sin(time * 4) * 2
      poly(
        g,
        [
          [k.cup[0] + 1, k.cup[1] - 45],
          [k.cup[0] + 25, k.cup[1] - 37 + wave],
          [k.cup[0] + 1, k.cup[1] - 28],
        ],
        '#E5484D'
      )
      const s = aim() ?? (keys && !rolling ? { a: angle, p: power } : null)
      if (s && !rolling && !done && splash <= 0) {
        for (let i = 1; i <= 9; i++) {
          const d = 10 + i * (6 + s.p * 13)
          disc(
            g,
            ball.x + Math.cos(s.a) * d,
            ball.y + Math.sin(s.a) * d,
            3.4 - i * 0.2,
            '#fff'
          )
        }
        const bx = clamp(ball.x - 30, 18, W - 78)
        const by = ball.y > 450 ? ball.y - 34 : ball.y + 20
        rr(g, bx, by, 60, 9, 5, 'rgba(0,0,0,.35)')
        rr(
          g,
          bx + 1.5,
          by + 1.5,
          57 * s.p,
          6,
          3,
          s.p > 0.8 ? '#E5484D' : s.p > 0.45 ? '#F2B600' : '#fff'
        )
      }
      if (splash <= 0) {
        const z = BALL * (1 - sunk)
        disc(g, ball.x + 1, ball.y + 2.5, z, 'rgba(0,0,0,.25)')
        disc(g, ball.x, ball.y, z, '#fff', 'rgba(0,0,0,.2)', 1)
        if (!rolling && !done && !drag && !shots && level === 1)
          txt(g, 'Drag back, then let go', 200, 496, 15, '#fff', 700)
      }
      g.restore()
    },
  }
}
