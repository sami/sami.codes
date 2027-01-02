import {
  COLOURS,
  type Api,
  type G,
  clamp,
  disc,
  hearts,
  int,
  many,
  pick,
  ramp,
  rampInt,
  rng,
  txt,
} from '../lib.ts'

const CX = 200
const CY = 190
const REACH = 142
const HEAD = 9
const GAP = 2 * Math.asin(HEAD / REACH) + 0.012
const TAU = Math.PI * 2
const apart = (a: number, b: number) =>
  Math.abs(((((a - b) % TAU) + TAU * 1.5) % TAU) - Math.PI)

export default function create(level: number, api: Api) {
  const r = rng(level * 211 + 9)
  const mode =
    level < 8
      ? 0
      : level < 22
        ? pick(r, [0, 1])
        : level < 45
          ? pick(r, [0, 1, 2])
          : pick(r, [1, 2, 3, 3])
  const speed = ramp(level, 1.15, 2.5) * (r() < 0.5 ? -1 : 1)
  const beat = ramp(level, 0.7, 1.5)
  const already = clamp(rampInt(level, 0, 8) + int(r, -1, 1), 0, 8)
  const pins: { a: number; own: boolean }[] = []
  for (let guard = 0; pins.length < already && guard < 400; guard++) {
    const a = r() * TAU
    if (pins.every((p) => apart(p.a, a) > GAP * 1.6))
      pins.push({ a, own: false })
  }
  const count = rampInt(level, 5, 14)
  let left = count
  let life = 3
  let turn = r() * TAU
  let time = 0
  let fly = -1
  let hurt = 0
  let done = false
  const colour = COLOURS[(level * 7) % 9]
  const status = () => api.hud(`${many(left, 'pin')} left`, hearts(life))
  status()
  /** How fast the wheel turns at a moment, by level type. */
  const spin = (t: number) =>
    mode === 0
      ? speed
      : mode === 1
        ? speed * (1 + 0.55 * Math.sin(t * beat * 2))
        : mode === 2
          ? speed * clamp(Math.sin(t * beat) * 3, -1, 1)
          : speed * (0.25 + 1.1 * Math.abs(Math.sin(t * beat)))

  const game = {
    pins,
    ready: () => fly < 0 && !done,
    /** Gap to the nearest pin if one were thrown right now. */
    look() {
      let a = turn
      for (let k = 0; k < 8; k++) a += spin(time + k / 120) / 120
      const hit = Math.PI / 2 - a
      return pins.reduce((m, p) => Math.min(m, apart(p.a, hit)), 9) - GAP
    },
    fire() {
      if (fly >= 0 || done || !left) return
      fly = 0
      api.sfx('tap')
    },
    down() {
      game.fire()
    },
    update(dt: number) {
      time += dt
      turn += spin(time) * dt
      if (hurt > 0) hurt -= dt
      if (fly < 0) return
      fly += dt * 15
      if (fly < 1) return
      fly = -1
      const a = Math.PI / 2 - turn
      if (pins.some((p) => apart(p.a, a) < GAP)) {
        life--
        hurt = 0.4
        api.sfx('bad')
        api.burst(CX, CY + REACH, COLOURS[0], 14)
        if (!life) {
          done = true
          api.lose(`${many(left, 'pin')} to go.`)
        }
      } else {
        pins.push({ a, own: true })
        left--
        api.sfx('pop')
        if (!left) {
          done = true
          api.win(life)
        }
      }
      status()
    },
    save: () => ({ pins, left, life, turn, time, fly }),
    load(s: any) {
      pins.splice(0, pins.length, ...s.pins)
      left = s.left
      life = s.life
      turn = s.turn
      time = s.time
      fly = s.fly
      status()
    },
    draw(g: G) {
      const T = api.T
      const sx = hurt > 0 ? Math.sin(hurt * 60) * 5 : 0
      g.save()
      g.translate(CX + sx, CY)
      g.rotate(turn)
      for (const p of pins) {
        const x = Math.cos(p.a)
        const y = Math.sin(p.a)
        g.strokeStyle = T.ink
        g.lineWidth = 2.5
        g.beginPath()
        g.moveTo(x * 50, y * 50)
        g.lineTo(x * REACH, y * REACH)
        g.stroke()
        disc(g, x * REACH, y * REACH, HEAD, p.own ? colour : T.ink)
      }
      disc(g, 0, 0, 58, colour)
      for (let k = 0; k < 6; k++)
        disc(
          g,
          Math.cos((k / 6) * TAU) * 44,
          Math.sin((k / 6) * TAU) * 44,
          4,
          'rgba(255,255,255,.55)'
        )
      g.restore()
      txt(g, left, CX + sx, CY, 44, '#fff', 800)
      const y0 = 408
      if (fly >= 0) {
        const y = y0 + (CY + REACH - y0) * fly
        disc(g, CX, y, HEAD, colour)
      }
      const show = Math.min(left - (fly >= 0 ? 1 : 0), 5)
      for (let k = 0; k < show; k++) {
        g.globalAlpha = 1 - k * 0.18
        disc(g, CX, y0 + k * 25, HEAD, colour)
      }
      g.globalAlpha = 1
    },
  }
  return game
}
